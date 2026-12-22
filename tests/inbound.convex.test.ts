import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  addIsoDays,
  DEFAULT_APP_TIMEZONE,
  today,
} from "../convex/lib/dates";
import { hmacSha256Hex } from "../convex/lib/hmac";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");
const SECRET = "inbound-test-secret";

beforeEach(() => {
  process.env.N8N_TO_CONVEX_SECRET = SECRET;
  process.env.APP_TIMEZONE = DEFAULT_APP_TIMEZONE;
  process.env.APP_URL = "http://localhost:3000";
});

afterEach(() => {
  delete process.env.N8N_TO_CONVEX_SECRET_PREVIOUS;
});

function todayIso(): string {
  return today(DEFAULT_APP_TIMEZONE, Date.now());
}

async function postSigned(
  t: ReturnType<typeof convexTest>,
  path: string,
  payload: Record<string, unknown>,
  options?: { secret?: string; signature?: string },
) {
  const body = JSON.stringify(payload);
  const signature =
    options?.signature ??
    `v1=${await hmacSha256Hex(options?.secret ?? SECRET, body)}`;
  return await t.fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Signature": signature,
    },
    body,
  });
}

function signedPayload(
  aud: string,
  extra: Record<string, unknown>,
  overrides?: { requestId?: string; sentAt?: number },
) {
  return {
    v: 1,
    aud,
    requestId: overrides?.requestId ?? crypto.randomUUID(),
    sentAt: overrides?.sentAt ?? Date.now(),
    ...extra,
  };
}

async function seedOverdueLoan(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: "https://clerk.example|owner",
      clerkUserId: "owner",
      displayName: "Sara K.",
      email: "sara@example.com",
      role: "user",
      isTrustedLender: false,
      createdAt: now,
    });
    const borrowerId = await ctx.db.insert("users", {
      tokenIdentifier: "https://clerk.example|borrower",
      clerkUserId: "borrower",
      displayName: "Omar R.",
      email: "omar@example.com",
      role: "user",
      isTrustedLender: false,
      createdAt: now,
    });
    const toolId = await ctx.db.insert("tools", {
      ownerId,
      name: "Cordless drill",
      category: "power_tools",
      condition: "good",
      description: "Two batteries.",
      status: "active",
      availability: "on_loan",
      createdAt: now,
      updatedAt: now,
    });
    const asOfDate = todayIso();
    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId,
      borrowerId,
      toolName: "Cordless drill",
      startDate: addIsoDays(asOfDate, -5),
      endDate: addIsoDays(asOfDate, -2),
      status: "approved",
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.patch("tools", toolId, { currentLoanId: loanId });
    return { loanId, asOfDate };
  });
}

describe("inbound HTTP auth", () => {
  it("rejects a bad signature with a generic 401", async () => {
    const t = convexTest(schema, modules);
    const response = await postSigned(
      t,
      "/n8n/overdue-loans",
      signedPayload("convex:overdue-loans", {
        asOfDate: todayIso(),
        runId: "run-1",
      }),
      { secret: "wrong-secret" },
    );
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
  });

  it("rejects a stale sentAt with a generic 401", async () => {
    const t = convexTest(schema, modules);
    const response = await postSigned(
      t,
      "/n8n/overdue-loans",
      signedPayload(
        "convex:overdue-loans",
        { asOfDate: todayIso(), runId: "run-1" },
        { sentAt: Date.now() - 10 * 60 * 1000 },
      ),
    );
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
  });

  it("rejects the wrong audience with a generic 401", async () => {
    const t = convexTest(schema, modules);
    const response = await postSigned(
      t,
      "/n8n/reminders",
      signedPayload("convex:overdue-loans", {
        reminderKey: "loan:2026-12-21",
        status: "sent",
        runId: "run-1",
      }),
    );
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
  });

  it("accepts a body signed with the previous secret", async () => {
    process.env.N8N_TO_CONVEX_SECRET_PREVIOUS = "previous-inbound-secret";
    const t = convexTest(schema, modules);
    const response = await postSigned(
      t,
      "/n8n/overdue-loans",
      signedPayload("convex:overdue-loans", {
        asOfDate: todayIso(),
        runId: "run-previous",
      }),
      { secret: "previous-inbound-secret" },
    );
    expect(response.status).toBe(200);
  });

  it("rejects a request with no signature", async () => {
    const t = convexTest(schema, modules);
    const response = await t.fetch("/n8n/overdue-loans", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        signedPayload("convex:overdue-loans", {
          asOfDate: todayIso(),
          runId: "run-unsigned",
        }),
      ),
    });
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
  });

  it("returns duplicate for a replayed requestId", async () => {
    const t = convexTest(schema, modules);
    const payload = signedPayload("convex:overdue-loans", {
      asOfDate: todayIso(),
      runId: "run-1",
    });
    const first = await postSigned(t, "/n8n/overdue-loans", payload);
    expect(first.status).toBe(200);
    const replay = await postSigned(t, "/n8n/overdue-loans", payload);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ duplicate: true });
  });
});

describe("inbound idempotency and leases", () => {
  it("leases an overdue loan once per day", async () => {
    const t = convexTest(schema, modules);
    const { loanId, asOfDate } = await seedOverdueLoan(t);

    const first = await t.mutation(internal.reminders.leaseOverdue, {
      asOfDate,
      runId: "run-a",
    });
    expect(first.items).toHaveLength(1);
    expect(first.items[0]?.reminderKey).toBe(`${loanId}:${asOfDate}`);
    expect(first.items[0]?.borrower).toEqual({
      firstName: "Omar",
      email: "omar@example.com",
    });
    expect(first.items[0]?.tool).toEqual({ name: "Cordless drill" });

    const second = await t.mutation(internal.reminders.leaseOverdue, {
      asOfDate,
      runId: "run-b",
    });
    expect(second.items).toEqual([]);
  });

  it("does not double-lease when two runs overlap", async () => {
    const t = convexTest(schema, modules);
    const { asOfDate } = await seedOverdueLoan(t);
    const [left, right] = await Promise.all([
      t.mutation(internal.reminders.leaseOverdue, {
        asOfDate,
        runId: "run-a",
      }),
      t.mutation(internal.reminders.leaseOverdue, {
        asOfDate,
        runId: "run-b",
      }),
    ]);
    expect(left.items.length + right.items.length).toBe(1);
  });

  it("does not duplicate a reminder write-back", async () => {
    const t = convexTest(schema, modules);
    const { loanId, asOfDate } = await seedOverdueLoan(t);
    const reminderKey = `${loanId}:${asOfDate}`;
    await t.mutation(internal.reminders.leaseOverdue, {
      asOfDate,
      runId: "run-a",
    });

    const first = await t.mutation(internal.reminders.recordResult, {
      reminderKey,
      status: "sent",
      runId: "run-a",
    });
    expect(first).toEqual({ ok: true });

    const retry = await t.mutation(internal.reminders.recordResult, {
      reminderKey,
      status: "failed",
      runId: "run-a",
      error: "smtp down",
    });
    expect(retry).toEqual({ ok: true, duplicate: true });

    const rows = await t.run(async (ctx) => {
      return await ctx.db.query("reminders").take(10);
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("sent");
  });

  it("does not duplicate a workflow error write-back", async () => {
    const t = convexTest(schema, modules);
    const args = {
      errorKey: "wf2:exec-1",
      workflowName: "WF2",
      executionId: "exec-1",
      message: "Send failed for omar@example.com",
    };
    expect(
      await t.mutation(internal.integration.recordWorkflowError, args),
    ).toEqual({
      ok: true,
    });
    expect(
      await t.mutation(internal.integration.recordWorkflowError, args),
    ).toEqual({
      ok: true,
      duplicate: true,
    });
    const rows = await t.run(async (ctx) => {
      return await ctx.db.query("automationErrors").take(10);
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.message).toBe("Send failed for [redacted]");
  });

  it("moves notification status forward once", async () => {
    const t = convexTest(schema, modules);
    const eventId = "evt-1";
    await t.run(async (ctx) => {
      const now = Date.now();
      const ownerId = await ctx.db.insert("users", {
        tokenIdentifier: "https://clerk.example|owner2",
        clerkUserId: "owner2",
        displayName: "Sara K.",
        email: "sara2@example.com",
        role: "user",
        isTrustedLender: false,
        createdAt: now,
      });
      const borrowerId = await ctx.db.insert("users", {
        tokenIdentifier: "https://clerk.example|borrower2",
        clerkUserId: "borrower2",
        displayName: "Omar R.",
        email: "omar2@example.com",
        role: "user",
        isTrustedLender: false,
        createdAt: now,
      });
      const toolId = await ctx.db.insert("tools", {
        ownerId,
        name: "Ladder",
        category: "ladders",
        condition: "good",
        description: "Two meters.",
        status: "active",
        availability: "available",
        createdAt: now,
        updatedAt: now,
      });
      const loanId = await ctx.db.insert("loans", {
        toolId,
        ownerId,
        borrowerId,
        toolName: "Ladder",
        startDate: todayIso(),
        endDate: todayIso(),
        status: "requested",
        createdAt: now,
        updatedAt: now,
      });
      await ctx.db.insert("notificationOutbox", {
        eventId,
        loanId,
        eventType: "loan.requested",
        recipientRole: "owner",
        status: "accepted",
        attempts: 1,
        createdAt: now,
        updatedAt: now,
      });
    });

    expect(
      await t.mutation(internal.notifications.recordStatus, {
        eventId,
        status: "notified",
        channel: "email",
      }),
    ).toEqual({ ok: true });
    expect(
      await t.mutation(internal.notifications.recordStatus, {
        eventId,
        status: "failed",
        channel: "email",
        error: "late failure",
      }),
    ).toEqual({ ok: true, duplicate: true });

    const rows = await t.run(async (ctx) => {
      return await ctx.db.query("notificationOutbox").take(10);
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("notified");
  });

  it("marks stale leases unknown and records an automation error", async () => {
    const t = convexTest(schema, modules);
    const { loanId, asOfDate } = await seedOverdueLoan(t);
    const reminderKey = `${loanId}:${asOfDate}`;
    await t.run(async (ctx) => {
      const now = Date.now() - 31 * 60 * 1000;
      await ctx.db.insert("reminders", {
        reminderKey,
        loanId: loanId as Id<"loans">,
        asOfDate,
        status: "sending",
        runId: "run-a",
        attempts: 0,
        createdAt: now,
        updatedAt: now,
      });
    });

    const result = await t.mutation(internal.reminders.expireStaleLeases, {});
    expect(result.expired).toBe(1);

    const reminder = await t.run(async (ctx) => {
      return await ctx.db
        .query("reminders")
        .withIndex("by_key", (q) => q.eq("reminderKey", reminderKey))
        .unique();
    });
    expect(reminder?.status).toBe("unknown");

    const errors = await t.run(async (ctx) => {
      return await ctx.db.query("automationErrors").take(10);
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]?.errorKey).toBe(`reminder:${reminderKey}`);
  });
});
