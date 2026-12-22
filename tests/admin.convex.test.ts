import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { api, internal } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");

function errorCode(error: unknown): string | undefined {
  if (error instanceof ConvexError) {
    const data = error.data as { code?: string };
    return data.code;
  }
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: { code?: string } }).data;
    return data?.code;
  }
  return undefined;
}

async function expectCode(promise: Promise<unknown>, code: string) {
  try {
    await promise;
    throw new Error(`expected ${code}`);
  } catch (error) {
    if (error instanceof Error && error.message === `expected ${code}`) {
      throw error;
    }
    expect(errorCode(error)).toBe(code);
  }
}

const sara = {
  subject: "user_sara",
  tokenIdentifier: "https://clerk.example|user_sara",
  email: "sara@example.com",
  givenName: "Sara",
  familyName: "Khan",
  name: "Sara Khan",
};

const omar = {
  subject: "user_omar",
  tokenIdentifier: "https://clerk.example|user_omar",
  email: "omar@example.com",
  givenName: "Omar",
  familyName: "Raza",
  name: "Omar Raza",
};

const listing = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "Two batteries and a charger.",
};

const page = { numItems: 10, cursor: null };

async function signIn(
  t: ReturnType<typeof convexTest>,
  identity: typeof sara,
) {
  const asUser = t.withIdentity(identity);
  await asUser.mutation(api.users.ensureMe, {});
  return asUser;
}

async function setupBoard() {
  const t = convexTest(schema, modules);
  const asSara = await signIn(t, sara);
  const asOmar = await signIn(t, omar);
  await t.mutation(internal.admin.setRole, {
    email: "omar@example.com",
    role: "admin",
  });
  const toolId = await asSara.mutation(api.tools.create, listing);
  const saraUser = await t.run(async (ctx) => {
    return await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", "sara@example.com"))
      .unique();
  });
  if (!saraUser) {
    throw new Error("expected Sara");
  }
  return { t, asSara, asOmar, toolId, saraId: saraUser._id };
}

describe("admin RBAC", () => {
  it("rejects every admin function from a non-admin with FORBIDDEN", async () => {
    const { t, asSara, toolId, saraId } = await setupBoard();
    const ids = await t.run(async (ctx) => {
      const loanId = await ctx.db.insert("loans", {
        toolId,
        ownerId: saraId,
        borrowerId: saraId,
        toolName: "Cordless drill",
        startDate: "2026-12-24",
        endDate: "2026-12-24",
        status: "requested",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const outboxId = await ctx.db.insert("notificationOutbox", {
        eventId: "event-forbidden",
        loanId,
        eventType: "loan.requested",
        recipientRole: "owner",
        status: "failed",
        attempts: 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const errorId = await ctx.db.insert("automationErrors", {
        errorKey: "wf:1",
        workflowName: "LendLoop WF1 Loan notifications",
        executionId: "1",
        message: "Email failed",
        createdAt: Date.now(),
      });
      return { outboxId, errorId };
    });

    await expectCode(
      asSara.query(api.admin.listTools, { paginationOpts: page }),
      "FORBIDDEN",
    );
    await expectCode(
      asSara.query(api.admin.listLoans, { paginationOpts: page }),
      "FORBIDDEN",
    );
    await expectCode(asSara.query(api.admin.listLenders, {}), "FORBIDDEN");
    await expectCode(
      asSara.query(api.admin.listAuditLog, { paginationOpts: page }),
      "FORBIDDEN",
    );
    await expectCode(asSara.query(api.admin.counts, {}), "FORBIDDEN");
    await expectCode(
      asSara.mutation(api.admin.removeTool, {
        toolId,
        reason: "Nope",
      }),
      "FORBIDDEN",
    );
    await expectCode(
      asSara.mutation(api.admin.setTrustedLender, {
        userId: saraId,
        trusted: true,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      asSara.query(api.admin.automationLog, {
        kind: "errors",
        paginationOpts: page,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      asSara.mutation(api.admin.resolveAutomationError, {
        errorId: ids.errorId,
      }),
      "FORBIDDEN",
    );
    await expectCode(
      asSara.mutation(api.admin.retryNotification, {
        outboxId: ids.outboxId,
      }),
      "FORBIDDEN",
    );
  });
});

describe("admin.removeTool", () => {
  it("writes a user audit row with the acting admin", async () => {
    const { t, asOmar, toolId } = await setupBoard();

    await asOmar.mutation(api.admin.removeTool, {
      toolId,
      reason: "Duplicate listing",
    });

    const audit = await t.run(async (ctx) => {
      return await ctx.db.query("auditLog").take(10);
    });
    const removal = audit.find((row) => row.action === "tool.removed_by_admin");
    const omarUser = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "omar@example.com"))
        .unique();
    });
    expect(removal?.actor).toBe("user");
    expect(removal?.actorId).toBe(omarUser?._id);
    expect(removal?.reason).toBe("Duplicate listing");
    expect(removal?.targetId).toBe(toolId);
  });
});

describe("admin.setTrustedLender", () => {
  it("updates the Trusted Lender flag on the tool DTO", async () => {
    const { t, asSara, asOmar, toolId, saraId } = await setupBoard();

    const before = await asOmar.query(api.tools.get, { toolId });
    expect(before.owner.isTrustedLender).toBe(false);

    await asOmar.mutation(api.admin.setTrustedLender, {
      userId: saraId,
      trusted: true,
    });

    const after = await asOmar.query(api.tools.get, { toolId });
    expect(after.owner.isTrustedLender).toBe(true);
    expect(after.owner).not.toHaveProperty("email");
    expect(after.owner).not.toHaveProperty("role");

    const listed = await asSara.query(api.tools.list, {
      paginationOpts: page,
    });
    expect(listed.page[0]?.owner.isTrustedLender).toBe(true);

    const lenders = await asOmar.query(api.admin.listLenders, {});
    expect(lenders[0]?.isTrustedLender).toBe(true);
    expect(lenders[0]).not.toHaveProperty("email");
    expect(lenders[0]).not.toHaveProperty("role");

    const audit = await t.run(async (ctx) => {
      return await ctx.db.query("auditLog").take(10);
    });
    const trusted = audit.find((row) => row.action === "user.trusted_set");
    const omarUser = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "omar@example.com"))
        .unique();
    });
    expect(trusted?.actor).toBe("user");
    expect(trusted?.actorId).toBe(omarUser?._id);
    expect(trusted?.targetId).toBe(saraId);

    await asOmar.mutation(api.admin.setTrustedLender, {
      userId: saraId,
      trusted: false,
    });
    const cleared = await asOmar.query(api.tools.get, { toolId });
    expect(cleared.owner.isTrustedLender).toBe(false);
  });
});
