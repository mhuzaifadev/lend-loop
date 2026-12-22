import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { addIsoDays, DEFAULT_APP_TIMEZONE, today } from "../convex/lib/dates";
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

function todayIso(): string {
  return today(DEFAULT_APP_TIMEZONE, Date.now());
}

async function setupBoard() {
  const t = convexTest(schema, modules);
  const asSara = t.withIdentity(sara);
  const asOmar = t.withIdentity(omar);
  const asZoya = t.withIdentity(zoya);
  const asLina = t.withIdentity(lina);
  await asSara.mutation(api.users.ensureMe, {});
  await asOmar.mutation(api.users.ensureMe, {});
  await asZoya.mutation(api.users.ensureMe, {});
  await asLina.mutation(api.users.ensureMe, {});
  await t.mutation(internal.admin.setRole, {
    email: "lina@example.com",
    role: "admin",
  });
  const toolId = await asSara.mutation(api.tools.create, {
    name: "Cordless drill",
    category: "power_tools" as const,
    condition: "good" as const,
    description: "Two batteries and a charger.",
  });
  const startDate = addIsoDays(todayIso(), 2);
  const loanId = await asOmar.mutation(api.loans.request, {
    toolId,
    startDate,
    endDate: startDate,
  });
  return { t, asSara, asOmar, asZoya, asLina, loanId };
}

const page = { numItems: 10, cursor: null };

describe("loan activity visibility", () => {
  it("shows each party only their own emails, and both the reminder", async () => {
    const board = await setupBoard();
    await board.t.run(async (ctx) => {
      const requested = await ctx.db
        .query("notificationOutbox")
        .withIndex("by_loan", (q) => q.eq("loanId", board.loanId))
        .unique();
      if (!requested) {
        throw new Error("expected outbox row");
      }
      await ctx.db.patch("notificationOutbox", requested._id, {
        status: "notified",
        channel: "email",
        updatedAt: Date.now(),
      });
      await ctx.db.insert("notificationOutbox", {
        eventId: "approval-event",
        loanId: board.loanId,
        eventType: "loan.approved",
        recipientRole: "borrower",
        status: "failed",
        attempts: 2,
        lastError: "smtp down",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      await ctx.db.insert("reminders", {
        reminderKey: `${board.loanId}:2026-12-21`,
        loanId: board.loanId,
        asOfDate: "2026-12-21",
        status: "sent",
        runId: "8",
        attempts: 0,
        sentAt: Date.now(),
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });

    const owner = await board.asSara.query(api.loans.get, { loanId: board.loanId });
    const borrower = await board.asOmar.query(api.loans.get, { loanId: board.loanId });
    const admin = await board.asLina.query(api.loans.get, { loanId: board.loanId });
    expect(await board.asZoya.query(api.loans.get, { loanId: board.loanId })).toBeNull();
    if (!owner || !borrower || !admin) {
      throw new Error("expected loans");
    }

    expect(Object.keys(owner).sort()).toEqual([
      "activity",
      "borrower",
      "category",
      "createdAt",
      "displayState",
      "endDate",
      "id",
      "owner",
      "startDate",
      "status",
      "toolId",
      "toolName",
      "viewerRole",
    ]);

    const ownerEmail = owner.activity.find((item) => item.kind === "notification");
    const borrowerEmail = borrower.activity.find(
      (item) => item.kind === "notification",
    );
    expect(ownerEmail?.label).toBe("Request email sent");
    expect(Object.keys(ownerEmail ?? {}).sort()).toEqual([
      "at",
      "kind",
      "label",
      "state",
      "tone",
    ]);
    expect(owner.activity.some((item) => item.label === "Approval email failed")).toBe(
      false,
    );
    expect(borrowerEmail?.label).toBe("Approval email failed");
    expect(borrowerEmail?.hint).toBe("Open the loan for pickup details.");
    expect(Object.keys(borrowerEmail ?? {}).sort()).toEqual([
      "at",
      "hint",
      "kind",
      "label",
      "state",
      "tone",
    ]);
    expect(borrower.activity.some((item) => item.label === "Request email sent")).toBe(
      false,
    );

    expect(owner.activity.some((item) => item.label === "Reminder sent")).toBe(true);
    expect(borrower.activity.some((item) => item.label === "Reminder sent")).toBe(true);
    expect(admin.activity.map((item) => item.label)).toEqual(
      expect.arrayContaining(["Request email sent", "Approval email failed", "Reminder sent"]),
    );

    for (const loan of [owner, borrower, admin]) {
      expect(JSON.stringify(loan)).not.toContain("@example.com");
      expect(JSON.stringify(loan)).not.toContain("smtp down");
      expect(JSON.stringify(loan)).not.toContain("approval-event");
    }
  });
});

describe("admin automation", () => {
  it("retries a failed delivery once, and mints a new id only after n8n reported the email failed", async () => {
    const board = await setupBoard();
    const original = await board.t.run(async (ctx) => {
      const row = await ctx.db
        .query("notificationOutbox")
        .withIndex("by_loan", (q) => q.eq("loanId", board.loanId))
        .unique();
      if (!row) {
        throw new Error("expected outbox row");
      }
      await ctx.db.patch("notificationOutbox", row._id, {
        status: "failed",
        attempts: 5,
        lastError: "n8n returned 500",
        updatedAt: Date.now(),
      });
      return row;
    });

    const first = await board.asLina.mutation(api.admin.retryNotification, {
      outboxId: original._id,
    });
    const second = await board.asLina.mutation(api.admin.retryNotification, {
      outboxId: original._id,
    });
    expect(first).toEqual({ retried: true });
    expect(second).toEqual({ retried: false });

    const kept = await board.t.run(async (ctx) => {
      return await ctx.db.get("notificationOutbox", original._id);
    });
    expect(kept?.status).toBe("pending");
    expect(kept?.attempts).toBe(0);
    expect(kept?.eventId).toBe(original.eventId);
    expect(kept?.channel).toBeUndefined();

    await board.t.run(async (ctx) => {
      await ctx.db.patch("notificationOutbox", original._id, {
        status: "failed",
        channel: "email",
        attempts: 1,
        lastError: "email failed",
        updatedAt: Date.now(),
      });
    });
    await board.asLina.mutation(api.admin.retryNotification, {
      outboxId: original._id,
    });
    const replaced = await board.t.run(async (ctx) => {
      return await ctx.db.get("notificationOutbox", original._id);
    });
    expect(replaced?.eventId).not.toBe(original.eventId);
    expect(replaced?.status).toBe("pending");

    const audits = await board.t.run(async (ctx) => {
      return await ctx.db.query("auditLog").take(20);
    });
    expect(
      audits.filter((row) => row.action === "notification.retried"),
    ).toHaveLength(2);
  });

  it("refuses to retry an email the loan has moved past", async () => {
    const board = await setupBoard();
    const outboxId = await board.t.run(async (ctx) => {
      const row = await ctx.db
        .query("notificationOutbox")
        .withIndex("by_loan", (q) => q.eq("loanId", board.loanId))
        .unique();
      if (!row) {
        throw new Error("expected outbox row");
      }
      await ctx.db.patch("notificationOutbox", row._id, {
        status: "failed",
        attempts: 1,
        updatedAt: Date.now(),
      });
      return row._id;
    });
    await board.asOmar.mutation(api.loans.cancel, { loanId: board.loanId });
    await expectCode(
      board.asLina.mutation(api.admin.retryNotification, { outboxId }),
      "CONFLICT",
    );
    const row = await board.t.run(async (ctx) => {
      return await ctx.db.get("notificationOutbox", outboxId);
    });
    expect(row?.status).toBe("failed");
  });

  it("resolves an error once and reopens it when the same email fails again", async () => {
    const board = await setupBoard();
    const outboxId = await board.t.run(async (ctx) => {
      const row = await ctx.db
        .query("notificationOutbox")
        .withIndex("by_loan", (q) => q.eq("loanId", board.loanId))
        .unique();
      if (!row) {
        throw new Error("expected outbox row");
      }
      return row._id;
    });
    await board.t.mutation(internal.notifications.markFailed, {
      outboxId,
      error: "n8n returned 500",
    });
    const errorId = await board.t.run(async (ctx) => {
      const error = await ctx.db.query("automationErrors").unique();
      if (!error) {
        throw new Error("expected error");
      }
      return error._id;
    });

    await board.asLina.mutation(api.admin.resolveAutomationError, { errorId });
    await board.asLina.mutation(api.admin.resolveAutomationError, { errorId });
    const audits = await board.t.run(async (ctx) => {
      return await ctx.db.query("auditLog").take(10);
    });
    expect(
      audits.filter((row) => row.action === "automation.error_resolved"),
    ).toHaveLength(1);

    await board.t.run(async (ctx) => {
      await ctx.db.patch("notificationOutbox", outboxId, { status: "sending" });
    });
    await board.t.mutation(internal.notifications.markFailed, {
      outboxId,
      error: "n8n returned 500 again",
    });
    const reopened = await board.t.run(async (ctx) => {
      return await ctx.db.get("automationErrors", errorId);
    });
    expect(reopened?.resolvedAt).toBeUndefined();
    expect(reopened?.message).toBe("n8n returned 500 again");

    const log = await board.asLina.query(api.admin.automationLog, {
      kind: "errors",
      paginationOpts: page,
    });
    expect(Object.keys(log.page[0] ?? {}).sort()).toEqual([
      "at",
      "detail",
      "errorId",
      "id",
      "kind",
      "nextStep",
      "retryable",
      "stale",
      "technicalDetail",
      "title",
      "tone",
    ]);
    expect(JSON.stringify(log)).not.toContain("@example.com");
  });
});
