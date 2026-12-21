import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  addIsoDays,
  DEFAULT_APP_TIMEZONE,
  today,
} from "../convex/lib/dates";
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

const zoya = {
  subject: "user_zoya",
  tokenIdentifier: "https://clerk.example|user_zoya",
  email: "zoya@example.com",
  givenName: "Zoya",
  familyName: "Ahmed",
  name: "Zoya Ahmed",
};

const lina = {
  subject: "user_lina",
  tokenIdentifier: "https://clerk.example|user_lina",
  email: "lina@example.com",
  givenName: "Lina",
  familyName: "Malik",
  name: "Lina Malik",
};

const listing = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "Two batteries and a charger.",
};

type ActorName = "anon" | "stranger" | "owner" | "borrower" | "admin";
type LoanAction = "approve" | "decline" | "cancel" | "markReturned";
type SeedStatus =
  | "requested"
  | "approved"
  | "declined"
  | "cancelled"
  | "returned";

function todayIso(): string {
  return today(DEFAULT_APP_TIMEZONE, Date.now());
}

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
  const asZoya = await signIn(t, zoya);
  const asLina = await signIn(t, lina);
  await t.mutation(internal.admin.setRole, {
    email: "lina@example.com",
    role: "admin",
  });
  const toolId = await asSara.mutation(api.tools.create, listing);
  return { t, asSara, asOmar, asZoya, asLina, toolId };
}

async function seedLoan(
  board: Awaited<ReturnType<typeof setupBoard>>,
  status: SeedStatus,
  dates: { startDate: string; endDate: string },
): Promise<Id<"loans">> {
  const loanId = await board.asOmar.mutation(api.loans.request, {
    toolId: board.toolId,
    startDate: dates.startDate,
    endDate: dates.endDate,
  });
  switch (status) {
    case "requested":
      return loanId;
    case "approved":
      await board.asSara.mutation(api.loans.approve, { loanId });
      return loanId;
    case "declined":
      await board.asSara.mutation(api.loans.decline, { loanId });
      return loanId;
    case "cancelled":
      await board.asOmar.mutation(api.loans.cancel, { loanId });
      return loanId;
    case "returned":
      await board.asSara.mutation(api.loans.approve, { loanId });
      await board.asSara.mutation(api.loans.markReturned, { loanId });
      return loanId;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

async function outboxRows(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    return await ctx.db.query("notificationOutbox").take(50);
  });
}

describe("loans invariants", () => {
  it("rejects a request for your own tool", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 1);
    await expectCode(
      board.asSara.mutation(api.loans.request, {
        toolId: board.toolId,
        startDate,
        endDate: startDate,
      }),
      "INVALID",
    );
  });

  it("allows only one open request per borrower per tool", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 1);
    await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate: startDate,
    });
    await expectCode(
      board.asOmar.mutation(api.loans.request, {
        toolId: board.toolId,
        startDate: addIsoDays(startDate, 2),
        endDate: addIsoDays(startDate, 3),
      }),
      "CONFLICT",
    );
  });

  it("rejects a 15-day range and a start date in the past", async () => {
    const board = await setupBoard();
    const startDate = todayIso();
    await expectCode(
      board.asOmar.mutation(api.loans.request, {
        toolId: board.toolId,
        startDate,
        endDate: addIsoDays(startDate, 14),
      }),
      "INVALID",
    );
    await expectCode(
      board.asOmar.mutation(api.loans.request, {
        toolId: board.toolId,
        startDate: addIsoDays(startDate, -1),
        endDate: startDate,
      }),
      "INVALID",
    );
  });

  it("accepts a 14-day range that starts today", async () => {
    const board = await setupBoard();
    const startDate = todayIso();
    const loanId = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate: addIsoDays(startDate, 13),
    });
    const loan = await board.asOmar.query(api.loans.get, { loanId });
    expect(loan).not.toBeNull();
    expect(loan?.startDate).toBe(startDate);
    expect(loan?.endDate).toBe(addIsoDays(startDate, 13));
  });

  it("rejects a request that overlaps an approved loan", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 2);
    const endDate = addIsoDays(startDate, 2);
    const loanId = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate,
    });
    await board.asSara.mutation(api.loans.approve, { loanId });
    await expectCode(
      board.asZoya.mutation(api.loans.request, {
        toolId: board.toolId,
        startDate: addIsoDays(startDate, 1),
        endDate: addIsoDays(endDate, 1),
      }),
      "CONFLICT",
    );
  });

  it("auto-cancels overlapping requests on approve and notifies those borrowers", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 2);
    const endDate = addIsoDays(startDate, 2);
    const omarLoan = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate,
    });
    const zoyaLoan = await board.asZoya.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate: addIsoDays(startDate, 1),
      endDate: addIsoDays(endDate, 1),
    });

    await board.asSara.mutation(api.loans.approve, {
      loanId: omarLoan,
      handoffNote: "Porch, after 6pm",
    });

    const cancelled = await board.asZoya.query(api.loans.get, { loanId: zoyaLoan });
    expect(cancelled?.status).toBe("cancelled");
    expect(cancelled?.cancelledBy).toBe("system");
    expect(Object.keys(cancelled ?? {}).sort()).toContain("cancelledBy");

    const rows = await outboxRows(board.t);
    const autoCancel = rows.filter(
      (row) => row.loanId === zoyaLoan && row.eventType === "loan.cancelled",
    );
    expect(autoCancel).toHaveLength(1);
    expect(autoCancel[0]?.recipientRole).toBe("borrower");
    expect(autoCancel[0]?.status).toBe("pending");
  });

  it("blocks owner delete while a loan is approved", async () => {
    const board = await setupBoard();
    const startDate = todayIso();
    const loanId = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate: addIsoDays(startDate, 1),
    });
    await board.asSara.mutation(api.loans.approve, { loanId });
    await expectCode(
      board.asSara.mutation(api.tools.remove, { toolId: board.toolId }),
      "CONFLICT",
    );
  });
});

describe("loans role x state x action", () => {
  const actors: ActorName[] = ["anon", "stranger", "owner", "borrower", "admin"];
  const statuses: SeedStatus[] = [
    "requested",
    "approved",
    "declined",
    "cancelled",
    "returned",
  ];
  const actions: LoanAction[] = ["approve", "decline", "cancel", "markReturned"];

  function expected(
    actor: ActorName,
    status: SeedStatus,
    action: LoanAction,
  ): "ok" | "UNAUTHENTICATED" | "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" {
    if (actor === "anon") {
      return "UNAUTHENTICATED";
    }
    if (actor === "stranger") {
      return "NOT_FOUND";
    }
    if (action === "approve" || action === "decline") {
      if (actor !== "owner") {
        return "FORBIDDEN";
      }
      return status === "requested" ? "ok" : "CONFLICT";
    }
    if (action === "markReturned") {
      if (actor !== "owner") {
        return "FORBIDDEN";
      }
      return status === "approved" ? "ok" : "CONFLICT";
    }
    if (actor === "admin") {
      return "FORBIDDEN";
    }
    if (status === "requested") {
      return actor === "borrower" ? "ok" : "FORBIDDEN";
    }
    if (status === "approved") {
      return actor === "owner" || actor === "borrower" ? "ok" : "FORBIDDEN";
    }
    return "CONFLICT";
  }

  for (const status of statuses) {
    for (const action of actions) {
      for (const actor of actors) {
        const want = expected(actor, status, action);
        it(`${actor} ${action} from ${status} -> ${want}`, async () => {
          const board = await setupBoard();
          const startDate = addIsoDays(todayIso(), 2);
          const loanId = await seedLoan(board, status, {
            startDate,
            endDate: addIsoDays(startDate, 2),
          });
          const mutate = (
            name: "approve" | "decline" | "cancel" | "markReturned",
          ) => {
            switch (actor) {
              case "anon":
                return board.t.mutation(api.loans[name], { loanId });
              case "stranger":
                return board.asZoya.mutation(api.loans[name], { loanId });
              case "owner":
                return board.asSara.mutation(api.loans[name], { loanId });
              case "borrower":
                return board.asOmar.mutation(api.loans[name], { loanId });
              case "admin":
                return board.asLina.mutation(api.loans[name], { loanId });
              default: {
                const exhaustive: never = actor;
                return exhaustive;
              }
            }
          };
          const run = () => mutate(action);
          if (want === "ok") {
            await expect(run()).resolves.toBeNull();
          } else {
            await expectCode(run(), want);
          }
        });
      }
    }
  }
});

describe("loans outbox", () => {
  it("writes exactly one pending outbox row per status change", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 2);
    const loanId = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate: addIsoDays(startDate, 1),
    });
    let rows = await outboxRows(board.t);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      loanId,
      eventType: "loan.requested",
      recipientRole: "owner",
      status: "pending",
    });

    await board.asSara.mutation(api.loans.approve, { loanId });
    rows = await outboxRows(board.t);
    expect(rows.filter((row) => row.loanId === loanId)).toHaveLength(2);
    expect(
      rows.filter(
        (row) => row.loanId === loanId && row.eventType === "loan.approved",
      ),
    ).toHaveLength(1);

    await board.asSara.mutation(api.loans.markReturned, { loanId });
    rows = await outboxRows(board.t);
    expect(
      rows.filter(
        (row) => row.loanId === loanId && row.eventType === "loan.returned",
      ),
    ).toHaveLength(1);
    expect(rows.every((row) => row.status === "pending")).toBe(true);
  });

  it("enqueues loan.cancelled when the owner deletes a listing with a pending request", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 1);
    const loanId = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate: startDate,
    });
    await board.asSara.mutation(api.tools.remove, { toolId: board.toolId });
    const rows = await outboxRows(board.t);
    expect(
      rows.filter(
        (row) => row.loanId === loanId && row.eventType === "loan.cancelled",
      ),
    ).toHaveLength(1);
  });

  it("enqueues loan.cancelled when an admin removes a listing with a pending request", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 1);
    const loanId = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate: startDate,
    });
    await board.asLina.mutation(api.admin.removeTool, {
      toolId: board.toolId,
      reason: "Duplicate listing",
    });
    const rows = await outboxRows(board.t);
    expect(
      rows.filter(
        (row) => row.loanId === loanId && row.eventType === "loan.cancelled",
      ),
    ).toHaveLength(1);
  });
});

describe("loans.get", () => {
  it("returns display names and hides the loan from strangers", async () => {
    const board = await setupBoard();
    const startDate = addIsoDays(todayIso(), 1);
    const loanId = await board.asOmar.mutation(api.loans.request, {
      toolId: board.toolId,
      startDate,
      endDate: startDate,
      note: "Need it for a shelf.",
    });
    const loan = await board.asSara.query(api.loans.get, { loanId });
    expect(loan).not.toBeNull();
    if (!loan) {
      throw new Error("expected loan");
    }
    expect(Object.keys(loan).sort()).toEqual([
      "activity",
      "borrower",
      "category",
      "createdAt",
      "displayState",
      "endDate",
      "id",
      "note",
      "owner",
      "startDate",
      "status",
      "toolId",
      "toolName",
      "viewerRole",
    ]);
    expect(Object.keys(loan.owner).sort()).toEqual([
      "displayName",
      "isTrustedLender",
    ]);
    expect(Object.keys(loan.borrower).sort()).toEqual(["displayName"]);
    expect(loan.owner.displayName).toBe("Sara K.");
    expect(loan.owner.isTrustedLender).toBe(false);
    expect(loan.borrower.displayName).toBe("Omar R.");
    expect(loan.toolId).toBe(board.toolId);
    expect(loan.category).toBe("power_tools");
    expect(loan).not.toHaveProperty("email");
    expect(loan.owner).not.toHaveProperty("email");
    expect(JSON.stringify(loan)).not.toContain("@example.com");

    expect(await board.asZoya.query(api.loans.get, { loanId })).toBeNull();

    const missingId = await board.t.run(async (ctx) => {
      const owner = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "sara@example.com"))
        .unique();
      const borrower = await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "omar@example.com"))
        .unique();
      if (!owner || !borrower) {
        throw new Error("expected users");
      }
      const id = await ctx.db.insert("loans", {
        toolId: board.toolId,
        ownerId: owner._id,
        borrowerId: borrower._id,
        toolName: "Cordless drill",
        startDate,
        endDate: startDate,
        status: "requested",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      await ctx.db.delete("loans", id);
      return id;
    });
    expect(await board.asSara.query(api.loans.get, { loanId: missingId })).toBeNull();
    expect(await board.asZoya.query(api.loans.get, { loanId: missingId })).toBeNull();
  });
});
