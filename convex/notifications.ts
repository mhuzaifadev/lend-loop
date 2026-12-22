import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { env, type MutationCtx } from "./_generated/server";
import { appError } from "./lib/auth";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./lib/functions";
import { notificationStillApplies } from "./lib/automation";
import { hmacSha256Hex } from "./lib/hmac";
import { firstNameOf, sanitizeReminderError } from "./lib/integrationText";
import {
  isFastRetry,
  OUTBOX_MAX_ATTEMPTS,
  OUTBOX_STUCK_SENDING_MS,
  OUTBOX_SWEEP_BATCH,
  outboxBackoffDelayMs,
} from "./lib/outboxBackoff";
import { outboxEventTypeValidator } from "./lib/validators";

const DELIVER_TIMEOUT_MS = 10_000;
const LOAN_EVENTS_PATH = "/webhook/lendloop/loan-events";

const loanEventFieldsValidator = v.object({
  eventId: v.string(),
  eventType: outboxEventTypeValidator,
  recipient: v.object({
    firstName: v.string(),
    email: v.string(),
  }),
  otherParty: v.object({
    firstName: v.string(),
  }),
  tool: v.object({
    name: v.string(),
  }),
  loan: v.object({
    id: v.string(),
    startDate: v.string(),
    endDate: v.string(),
  }),
  links: v.object({
    loan: v.string(),
  }),
  extra: v.optional(
    v.object({
      handoffNote: v.string(),
    }),
  ),
});

type OutboxEventType = Doc<"notificationOutbox">["eventType"];

function loanLink(loanId: Id<"loans">): string {
  const base = env.APP_URL?.trim() || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/loans/${loanId}`;
}

function hookUrl(): string | null {
  const base = env.LENDLOOP_N8N_HOOK_URL?.trim();
  if (!base) {
    return null;
  }
  return `${base.replace(/\/$/, "")}${LOAN_EVENTS_PATH}`;
}

function signingSecret(): string | null {
  const secret = env.CONVEX_TO_N8N_SECRET?.trim();
  return secret || null;
}

async function outboxById(
  ctx: MutationCtx,
  outboxId: Id<"notificationOutbox">,
): Promise<Doc<"notificationOutbox"> | null> {
  return await ctx.db.get("notificationOutbox", outboxId);
}

async function upsertOutboxError(
  ctx: MutationCtx,
  eventId: string,
  message: string,
  now: number,
): Promise<void> {
  const errorKey = `outbox:${eventId}`;
  const existing = await ctx.db
    .query("automationErrors")
    .withIndex("by_key", (q) => q.eq("errorKey", errorKey))
    .unique();
  if (!existing) {
    await ctx.db.insert("automationErrors", {
      errorKey,
      workflowName: "Convex outbox delivery",
      executionId: eventId,
      message,
      createdAt: now,
    });
    return;
  }
  await ctx.db.patch("automationErrors", existing._id, {
    message,
    resolvedAt: undefined,
    ...(existing.resolvedAt ? { createdAt: now } : {}),
  });
}

async function resolveOutboxError(
  ctx: MutationCtx,
  eventId: string,
  now: number,
): Promise<void> {
  const existing = await ctx.db
    .query("automationErrors")
    .withIndex("by_key", (q) => q.eq("errorKey", `outbox:${eventId}`))
    .unique();
  if (!existing || existing.resolvedAt !== undefined) {
    return;
  }
  await ctx.db.patch("automationErrors", existing._id, { resolvedAt: now });
}

export async function requeueFailedOutbox(
  ctx: MutationCtx,
  outboxId: Id<"notificationOutbox">,
): Promise<{ retried: false } | { retried: true; loanId: Id<"loans"> }> {
  const row = await outboxById(ctx, outboxId);
  if (!row) {
    throw appError("NOT_FOUND");
  }
  if (row.status !== "failed") {
    return { retried: false };
  }
  const loan = await ctx.db.get("loans", row.loanId);
  if (!loan) {
    throw appError("NOT_FOUND");
  }
  if (!notificationStillApplies(loan.status, row.eventType)) {
    throw appError("CONFLICT", "That email is no longer needed.");
  }

  const now = Date.now();
  const eventId = row.channel ? crypto.randomUUID() : row.eventId;
  await resolveOutboxError(ctx, row.eventId, now);
  await ctx.db.patch("notificationOutbox", row._id, {
    eventId,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    lastError: undefined,
    channel: undefined,
    updatedAt: now,
  });
  await scheduleDeliver(ctx, row._id);
  return { retried: true, loanId: row.loanId };
}

async function scheduleDeliver(
  ctx: MutationCtx,
  outboxId: Id<"notificationOutbox">,
  delayMs = 0,
): Promise<void> {
  await ctx.scheduler.runAfter(delayMs, internal.notifications.deliver, {
    outboxId,
  });
}

export async function enqueue(
  ctx: MutationCtx,
  args: {
    loanId: Id<"loans">;
    eventType: OutboxEventType;
    recipientRole: "owner" | "borrower";
  },
): Promise<void> {
  const now = Date.now();
  const outboxId = await ctx.db.insert("notificationOutbox", {
    eventId: crypto.randomUUID(),
    loanId: args.loanId,
    eventType: args.eventType,
    recipientRole: args.recipientRole,
    status: "pending",
    attempts: 0,
    nextAttemptAt: now,
    createdAt: now,
    updatedAt: now,
  });
  await scheduleDeliver(ctx, outboxId);
}

export const buildPayload = internalQuery({
  args: { outboxId: v.id("notificationOutbox") },
  returns: v.union(loanEventFieldsValidator, v.null()),
  handler: async (ctx, args) => {
    const row = await ctx.db.get("notificationOutbox", args.outboxId);
    if (!row) {
      return null;
    }
    const loan = await ctx.db.get("loans", row.loanId);
    if (!loan) {
      return null;
    }
    const recipientId =
      row.recipientRole === "owner" ? loan.ownerId : loan.borrowerId;
    const otherPartyId =
      row.recipientRole === "owner" ? loan.borrowerId : loan.ownerId;
    const recipient = await ctx.db.get("users", recipientId);
    const otherParty = await ctx.db.get("users", otherPartyId);
    if (!recipient || !otherParty) {
      return null;
    }

    const payload = {
      eventId: row.eventId,
      eventType: row.eventType,
      recipient: {
        firstName: firstNameOf(recipient.displayName),
        email: recipient.email,
      },
      otherParty: {
        firstName: firstNameOf(otherParty.displayName),
      },
      tool: { name: loan.toolName },
      loan: {
        id: loan._id,
        startDate: loan.startDate,
        endDate: loan.endDate,
      },
      links: { loan: loanLink(loan._id) },
    };

    if (row.eventType === "loan.approved" && loan.handoffNote) {
      return { ...payload, extra: { handoffNote: loan.handoffNote } };
    }
    return payload;
  },
});

export const markSending = internalMutation({
  args: { outboxId: v.id("notificationOutbox") },
  returns: v.union(
    v.object({
      claimed: v.literal(true),
      attempts: v.number(),
      eventId: v.string(),
    }),
    v.object({ claimed: v.literal(false) }),
  ),
  handler: async (ctx, args) => {
    const row = await outboxById(ctx, args.outboxId);
    if (!row || row.status !== "pending") {
      return { claimed: false as const };
    }
    const now = Date.now();
    if (row.nextAttemptAt !== undefined && row.nextAttemptAt > now) {
      return { claimed: false as const };
    }
    const attempts = row.attempts + 1;
    await ctx.db.patch("notificationOutbox", row._id, {
      status: "sending",
      attempts,
      updatedAt: now,
    });
    return { claimed: true as const, attempts, eventId: row.eventId };
  },
});

export const markAccepted = internalMutation({
  args: { outboxId: v.id("notificationOutbox") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await outboxById(ctx, args.outboxId);
    if (!row || row.status !== "sending") {
      return null;
    }
    await ctx.db.patch("notificationOutbox", row._id, {
      status: "accepted",
      lastError: undefined,
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const markRetry = internalMutation({
  args: {
    outboxId: v.id("notificationOutbox"),
    error: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await outboxById(ctx, args.outboxId);
    if (!row || row.status !== "sending") {
      return null;
    }
    const delayMs = outboxBackoffDelayMs(
      row.attempts,
      isFastRetry(env.OUTBOX_FAST_RETRY),
    );
    const now = Date.now();
    await ctx.db.patch("notificationOutbox", row._id, {
      status: "pending",
      nextAttemptAt: now + delayMs,
      lastError: sanitizeReminderError(args.error),
      updatedAt: now,
    });
    await scheduleDeliver(ctx, row._id, delayMs);
    return null;
  },
});

export const markFailed = internalMutation({
  args: {
    outboxId: v.id("notificationOutbox"),
    error: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await outboxById(ctx, args.outboxId);
    if (!row || row.status === "notified" || row.status === "failed") {
      return null;
    }
    const now = Date.now();
    const message = sanitizeReminderError(args.error) ?? "Delivery failed";
    await ctx.db.patch("notificationOutbox", row._id, {
      status: "failed",
      lastError: message,
      nextAttemptAt: undefined,
      updatedAt: now,
    });
    await upsertOutboxError(ctx, row.eventId, message, now);
    return null;
  },
});

export const deliver = internalAction({
  args: { outboxId: v.id("notificationOutbox") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const claimed = await ctx.runMutation(internal.notifications.markSending, {
      outboxId: args.outboxId,
    });
    if (!claimed.claimed) {
      return null;
    }

    const fields = await ctx.runQuery(internal.notifications.buildPayload, {
      outboxId: args.outboxId,
    });
    if (!fields) {
      await ctx.runMutation(internal.notifications.markFailed, {
        outboxId: args.outboxId,
        error: "loan missing",
      });
      return null;
    }
    const payload = {
      v: 1 as const,
      aud: "n8n:loan-events" as const,
      requestId: crypto.randomUUID(),
      sentAt: Date.now(),
      ...fields,
    };

    const url = hookUrl();
    const secret = signingSecret();
    if (!url || !secret) {
      await failOrRetry(
        ctx,
        args.outboxId,
        claimed.attempts,
        !url ? "n8n hook URL is not set" : "signing secret is not set",
        true,
      );
      return null;
    }

    const body = JSON.stringify(payload);
    const signature = await hmacSha256Hex(secret, body);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DELIVER_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-LendLoop-Signature": `v1=${signature}`,
          "X-LendLoop-Request-Id": payload.requestId,
        },
        body,
        signal: controller.signal,
      });
      if (response.ok) {
        await ctx.runMutation(internal.notifications.markAccepted, {
          outboxId: args.outboxId,
        });
        return null;
      }
      const retryable =
        response.status === 408 ||
        response.status === 429 ||
        response.status >= 500;
      await failOrRetry(
        ctx,
        args.outboxId,
        claimed.attempts,
        `n8n returned ${response.status}`,
        retryable,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "n8n request failed";
      await failOrRetry(ctx, args.outboxId, claimed.attempts, message, true);
    } finally {
      clearTimeout(timer);
    }
    return null;
  },
});

async function failOrRetry(
  ctx: {
    runMutation: {
      (
        ref: typeof internal.notifications.markRetry,
        args: { outboxId: Id<"notificationOutbox">; error: string },
      ): Promise<null>;
      (
        ref: typeof internal.notifications.markFailed,
        args: { outboxId: Id<"notificationOutbox">; error: string },
      ): Promise<null>;
    };
  },
  outboxId: Id<"notificationOutbox">,
  attempts: number,
  error: string,
  retryable: boolean,
): Promise<void> {
  if (retryable && attempts < OUTBOX_MAX_ATTEMPTS) {
    await ctx.runMutation(internal.notifications.markRetry, {
      outboxId,
      error,
    });
    return;
  }
  await ctx.runMutation(internal.notifications.markFailed, {
    outboxId,
    error,
  });
}

export const sweepOutbox = internalMutation({
  args: {},
  returns: v.object({ scheduled: v.number() }),
  handler: async (ctx) => {
    const now = Date.now();
    let scheduled = 0;

    const pending = await ctx.db
      .query("notificationOutbox")
      .withIndex("by_status_next", (q) => q.eq("status", "pending"))
      .take(OUTBOX_SWEEP_BATCH);
    for (const row of pending) {
      if (row.nextAttemptAt !== undefined && row.nextAttemptAt > now) {
        continue;
      }
      await scheduleDeliver(ctx, row._id);
      scheduled += 1;
    }

    const sending = await ctx.db
      .query("notificationOutbox")
      .withIndex("by_status_next", (q) => q.eq("status", "sending"))
      .take(OUTBOX_SWEEP_BATCH);
    for (const row of sending) {
      if (now - row.updatedAt < OUTBOX_STUCK_SENDING_MS) {
        continue;
      }
      await ctx.db.patch("notificationOutbox", row._id, {
        status: "pending",
        nextAttemptAt: now,
        updatedAt: now,
      });
      await scheduleDeliver(ctx, row._id);
      scheduled += 1;
    }

    return { scheduled };
  },
});

export const recordStatus = internalMutation({
  args: {
    eventId: v.string(),
    status: v.union(v.literal("notified"), v.literal("failed")),
    channel: v.string(),
    error: v.optional(v.string()),
  },
  returns: v.object({
    ok: v.boolean(),
    duplicate: v.optional(v.boolean()),
  }),
  handler: async (ctx, args) => {
    const row = await ctx.db
      .query("notificationOutbox")
      .withIndex("by_eventId", (q) => q.eq("eventId", args.eventId))
      .unique();
    if (!row) {
      return { ok: true };
    }
    if (row.status === "notified" || row.status === args.status) {
      return { ok: true, duplicate: true };
    }
    if (row.status !== "accepted" && row.status !== "sending") {
      return { ok: true };
    }

    const now = Date.now();
    const message =
      args.status === "failed"
        ? (sanitizeReminderError(args.error) ?? "Delivery failed")
        : undefined;
    await ctx.db.patch("notificationOutbox", row._id, {
      status: args.status,
      channel: args.channel,
      lastError: message,
      updatedAt: now,
    });
    if (message) {
      await upsertOutboxError(ctx, row.eventId, message, now);
    }
    return { ok: true };
  },
});
