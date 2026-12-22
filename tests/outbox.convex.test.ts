import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import {
  addIsoDays,
  DEFAULT_APP_TIMEZONE,
  today,
} from "../convex/lib/dates";
import { hmacSha256Hex, verifySignature } from "../convex/lib/hmac";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");
const SECRET = "outbound-test-secret";
const HOOK = "https://n8n.example.test";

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

beforeEach(() => {
  process.env.APP_TIMEZONE = DEFAULT_APP_TIMEZONE;
  process.env.APP_URL = "http://localhost:3000";
  process.env.CONVEX_TO_N8N_SECRET = SECRET;
  process.env.LENDLOOP_N8N_HOOK_URL = HOOK;
  process.env.OUTBOX_FAST_RETRY = "1";
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function todayIso(): string {
  return today(DEFAULT_APP_TIMEZONE, Date.now());
}

async function setupBoard() {
  const t = convexTest(schema, modules);
  const asSara = t.withIdentity(sara);
  const asOmar = t.withIdentity(omar);
  await asSara.mutation(api.users.ensureMe, {});
  await asOmar.mutation(api.users.ensureMe, {});
  const toolId = await asSara.mutation(api.tools.create, {
    name: "Cordless drill",
    category: "power_tools",
    condition: "good",
    description: "Two batteries and a charger.",
  });
  return { t, asSara, asOmar, toolId };
}

async function requestLoan(board: Awaited<ReturnType<typeof setupBoard>>) {
  const startDate = addIsoDays(todayIso(), 1);
  const loanId = await board.asOmar.mutation(api.loans.request, {
    toolId: board.toolId,
    startDate,
    endDate: addIsoDays(startDate, 1),
    note: "Please leave it on the porch.",
  });
  const row = await board.t.run(async (ctx) => {
    return await ctx.db
      .query("notificationOutbox")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .unique();
  });
  if (!row) {
    throw new Error("expected outbox row");
  }
  return { loanId, row };
}

describe("outbox delivery", () => {
  it("lets only one concurrent claim move a pending row to sending", async () => {
    const board = await setupBoard();
    const { row } = await requestLoan(board);

    const [first, second] = await Promise.all([
      board.t.mutation(internal.notifications.markSending, {
        outboxId: row._id,
      }),
      board.t.mutation(internal.notifications.markSending, {
        outboxId: row._id,
      }),
    ]);
    const claims = [first, second];
    expect(claims.filter((claim) => claim.claimed)).toHaveLength(1);
    expect(claims.find((claim) => claim.claimed)).toMatchObject({ attempts: 1 });
    expect(claims.find((claim) => !claim.claimed)).toEqual({ claimed: false });
  });

  it("builds only the allow-listed payload fields", async () => {
    const board = await setupBoard();
    const { loanId, row } = await requestLoan(board);
    const fields = await board.t.query(internal.notifications.buildPayload, {
      outboxId: row._id,
    });
    expect(fields).not.toBeNull();
    expect(Object.keys(fields ?? {}).sort()).toEqual(
      [
        "eventId",
        "eventType",
        "links",
        "loan",
        "otherParty",
        "recipient",
        "tool",
      ].sort(),
    );
    expect(fields?.recipient).toEqual({
      firstName: "Sara",
      email: "sara@example.com",
    });
    expect(fields?.otherParty).toEqual({ firstName: "Omar" });
    expect(fields?.tool).toEqual({ name: "Cordless drill" });
    expect(fields?.loan.id).toBe(loanId);
    expect(fields?.links.loan).toBe(`http://localhost:3000/loans/${loanId}`);
    expect(JSON.stringify(fields)).not.toContain("porch");
    expect(JSON.stringify(fields)).not.toContain("Khan");
    expect(JSON.stringify(fields)).not.toContain("omar@example.com");

    await board.asSara.mutation(api.loans.approve, {
      loanId,
      handoffNote: "Porch, after 6pm",
    });
    const approved = await board.t.run(async (ctx) => {
      const rows = await ctx.db
        .query("notificationOutbox")
        .withIndex("by_loan", (q) => q.eq("loanId", loanId))
        .take(10);
      return rows.find((item) => item.eventType === "loan.approved") ?? null;
    });
    const approvedFields = await board.t.query(
      internal.notifications.buildPayload,
      { outboxId: approved!._id },
    );
    expect(Object.keys(approvedFields ?? {}).sort()).toEqual(
      [
        "eventId",
        "eventType",
        "extra",
        "links",
        "loan",
        "otherParty",
        "recipient",
        "tool",
      ].sort(),
    );
    expect(
      approvedFields && "extra" in approvedFields
        ? approvedFields.extra
        : undefined,
    ).toEqual({ handoffNote: "Porch, after 6pm" });
    expect(approvedFields?.recipient.email).toBe("omar@example.com");
    expect(JSON.stringify(approvedFields)).not.toContain("sara@example.com");
  });

  it("signs the exact raw body and marks the row accepted on 202", async () => {
    const board = await setupBoard();
    const { row } = await requestLoan(board);
    const fetchMock = vi.fn(async (input: string | URL, init?: RequestInit) => {
      const body = String(init?.body ?? "");
      const headers = new Headers(init?.headers);
      expect(String(input)).toBe(`${HOOK}/webhook/lendloop/loan-events`);
      expect(
        await verifySignature(
          [SECRET],
          body,
          headers.get("X-LendLoop-Signature"),
        ),
      ).toBe(true);
      const parsed = JSON.parse(body) as Record<string, unknown>;
      expect(Object.keys(parsed).sort()).toEqual(
        [
          "aud",
          "eventId",
          "eventType",
          "links",
          "loan",
          "otherParty",
          "recipient",
          "requestId",
          "sentAt",
          "tool",
          "v",
        ].sort(),
      );
      expect(parsed.aud).toBe("n8n:loan-events");
      expect(parsed.eventId).toBe(row.eventId);
      return new Response(JSON.stringify({ status: "accepted" }), {
        status: 202,
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    await board.t.action(internal.notifications.deliver, { outboxId: row._id });
    const matchingCalls = fetchMock.mock.calls.filter((call) => {
      const body = String(call[1]?.body ?? "");
      return body.includes(row.eventId);
    });
    expect(matchingCalls).toHaveLength(1);

    const updated = await board.t.run(async (ctx) => {
      return await ctx.db.get("notificationOutbox", row._id);
    });
    expect(updated?.status).toBe("accepted");
  });

  it("fails a 400 immediately and does not schedule another attempt", async () => {
    const board = await setupBoard();
    const { row } = await requestLoan(board);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad", { status: 400 })),
    );

    await board.t.action(internal.notifications.deliver, { outboxId: row._id });
    const current = await board.t.run(async (ctx) => {
      return await ctx.db.get("notificationOutbox", row._id);
    });
    expect(current?.status).toBe("failed");
    expect(current?.attempts).toBe(1);
    expect(current?.nextAttemptAt).toBeUndefined();
    expect(current?.lastError).toContain("400");
  });

  it("retries a 500 with backoff and fails after the last attempt", async () => {
    const board = await setupBoard();
    const { row } = await requestLoan(board);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 500 })),
    );

    await board.t.action(internal.notifications.deliver, { outboxId: row._id });
    let current = await board.t.run(async (ctx) => {
      return await ctx.db.get("notificationOutbox", row._id);
    });
    expect(current?.status).toBe("pending");
    expect(current?.attempts).toBe(1);
    expect(current?.nextAttemptAt).toBeGreaterThan(Date.now());
    expect(current?.lastError).toContain("500");

    for (let attempt = 2; attempt <= 5; attempt += 1) {
      await board.t.run(async (ctx) => {
        await ctx.db.patch("notificationOutbox", row._id, {
          nextAttemptAt: Date.now() - 1,
        });
      });
      await board.t.action(internal.notifications.deliver, {
        outboxId: row._id,
      });
    }

    current = await board.t.run(async (ctx) => {
      return await ctx.db.get("notificationOutbox", row._id);
    });
    expect(current?.status).toBe("failed");
    expect(current?.attempts).toBe(5);

    const errors = await board.t.run(async (ctx) => {
      return await ctx.db.query("automationErrors").take(10);
    });
    expect(errors).toHaveLength(1);
    expect(errors[0]?.errorKey).toBe(`outbox:${row.eventId}`);
  });

  it("moves sending or accepted rows to notified or failed, and stays idempotent", async () => {
    const t = convexTest(schema, modules);
    const eventSending = "event-sending";
    const eventAccepted = "event-accepted";
    await t.run(async (ctx) => {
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
        eventId: eventSending,
        loanId,
        eventType: "loan.requested",
        recipientRole: "owner",
        status: "sending",
        attempts: 1,
        createdAt: now,
        updatedAt: now,
      });
      await ctx.db.insert("notificationOutbox", {
        eventId: eventAccepted,
        loanId,
        eventType: "loan.approved",
        recipientRole: "borrower",
        status: "accepted",
        attempts: 1,
        createdAt: now,
        updatedAt: now,
      });
    });

    expect(
      await t.mutation(internal.notifications.recordStatus, {
        eventId: eventSending,
        status: "notified",
        channel: "email",
      }),
    ).toEqual({ ok: true });
    expect(
      await t.mutation(internal.notifications.recordStatus, {
        eventId: eventAccepted,
        status: "failed",
        channel: "email",
        error: "smtp failed for owner@example.com",
      }),
    ).toEqual({ ok: true });
    expect(
      await t.mutation(internal.notifications.recordStatus, {
        eventId: eventSending,
        status: "failed",
        channel: "email",
      }),
    ).toEqual({ ok: true, duplicate: true });

    const rows = await t.run(async (ctx) => {
      return await ctx.db.query("notificationOutbox").take(10);
    });
    expect(rows.find((row) => row.eventId === eventSending)?.status).toBe(
      "notified",
    );
    const failed = rows.find((row) => row.eventId === eventAccepted);
    expect(failed?.status).toBe("failed");
    expect(failed?.lastError).toBe("smtp failed for [redacted]");
  });
});

describe("outbound hmac", () => {
  it("round-trips, rejects a tampered body, and accepts the previous secret", async () => {
    const body = '{"v":1,"aud":"n8n:loan-events"}';
    const hex = await hmacSha256Hex(SECRET, body);
    await expect(
      verifySignature([SECRET], body, `v1=${hex}`),
    ).resolves.toBe(true);
    await expect(
      verifySignature([SECRET], '{"v":1,"aud":"n8n:other"}', `v1=${hex}`),
    ).resolves.toBe(false);
    await expect(
      verifySignature(["new-secret", SECRET], body, `v1=${hex}`),
    ).resolves.toBe(true);
  });
});
