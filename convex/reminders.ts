import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { env, type MutationCtx } from "./_generated/server";
import { appError } from "./lib/auth";
import {
  addIsoDays,
  daysBetween,
  DEFAULT_APP_TIMEZONE,
  isIsoDate,
  today,
} from "./lib/dates";
import { internalMutation } from "./lib/functions";
import {
  firstNameOf,
  sanitizeAutomationMessage,
  sanitizeReminderError,
} from "./lib/integrationText";

const LEASE_LIMIT_DEFAULT = 100;
const LEASE_SCAN = 200;
const STALE_LEASE_MS = 30 * 60 * 1000;
const STALE_SCAN = 100;

const overdueItemValidator = v.object({
  reminderKey: v.string(),
  borrower: v.object({
    firstName: v.string(),
    email: v.string(),
  }),
  tool: v.object({
    name: v.string(),
  }),
  dueDate: v.string(),
  daysOverdue: v.number(),
  links: v.object({
    loan: v.string(),
  }),
});

function appTimeZone(): string {
  return env.APP_TIMEZONE?.trim() || DEFAULT_APP_TIMEZONE;
}

function appToday(): string {
  return today(appTimeZone(), Date.now());
}

function loanLink(loanId: Id<"loans">): string {
  const base = env.APP_URL?.trim() || "http://localhost:3000";
  return `${base.replace(/\/$/, "")}/loans/${loanId}`;
}

function assertAsOfDate(asOfDate: string): void {
  if (!isIsoDate(asOfDate)) {
    throw appError("INVALID", "asOfDate must be YYYY-MM-DD.");
  }
  const todayIso = appToday();
  const yesterdayIso = addIsoDays(todayIso, -1);
  if (asOfDate !== todayIso && asOfDate !== yesterdayIso) {
    throw appError("INVALID", "asOfDate must be today or yesterday.");
  }
}

async function reminderByKey(
  ctx: MutationCtx,
  reminderKey: string,
): Promise<Doc<"reminders"> | null> {
  return await ctx.db
    .query("reminders")
    .withIndex("by_key", (q) => q.eq("reminderKey", reminderKey))
    .unique();
}

export const leaseOverdue = internalMutation({
  args: {
    asOfDate: v.string(),
    runId: v.string(),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    items: v.array(overdueItemValidator),
    hasMore: v.boolean(),
  }),
  handler: async (ctx, args) => {
    assertAsOfDate(args.asOfDate);
    const limit = Math.min(
      Math.max(args.limit ?? LEASE_LIMIT_DEFAULT, 1),
      LEASE_LIMIT_DEFAULT,
    );
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_endDate", (q) =>
        q.eq("status", "approved").lt("endDate", args.asOfDate),
      )
      .take(LEASE_SCAN);

    const items: Array<{
      reminderKey: string;
      borrower: { firstName: string; email: string };
      tool: { name: string };
      dueDate: string;
      daysOverdue: number;
      links: { loan: string };
    }> = [];
    let hasMore = loans.length === LEASE_SCAN;

    for (const loan of loans) {
      if (items.length >= limit) {
        hasMore = true;
        break;
      }
      const reminderKey = `${loan._id}:${args.asOfDate}`;
      const existing = await reminderByKey(ctx, reminderKey);
      if (
        existing &&
        (existing.status === "sent" ||
          existing.status === "sending" ||
          existing.status === "unknown")
      ) {
        continue;
      }

      const borrower = await ctx.db.get("users", loan.borrowerId);
      if (!borrower) {
        continue;
      }

      const now = Date.now();
      if (existing && existing.status === "failed") {
        await ctx.db.patch("reminders", existing._id, {
          status: "sending",
          runId: args.runId,
          lastError: undefined,
          updatedAt: now,
        });
      } else if (!existing) {
        await ctx.db.insert("reminders", {
          reminderKey,
          loanId: loan._id,
          asOfDate: args.asOfDate,
          status: "sending",
          runId: args.runId,
          attempts: 0,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        continue;
      }

      items.push({
        reminderKey,
        borrower: {
          firstName: firstNameOf(borrower.displayName),
          email: borrower.email,
        },
        tool: { name: loan.toolName },
        dueDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, args.asOfDate),
        links: { loan: loanLink(loan._id) },
      });
    }

    return {
      items,
      hasMore,
    };
  },
});

export const recordResult = internalMutation({
  args: {
    reminderKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    runId: v.string(),
    error: v.optional(v.string()),
  },
  returns: v.object({
    ok: v.boolean(),
    duplicate: v.optional(v.boolean()),
  }),
  handler: async (ctx, args) => {
    const row = await reminderByKey(ctx, args.reminderKey);
    if (!row) {
      return { ok: true };
    }
    if (row.status === "sent") {
      return { ok: true, duplicate: true };
    }
    if (row.runId !== args.runId) {
      return { ok: true };
    }
    if (row.status !== "sending" && row.status !== "failed") {
      return { ok: true };
    }

    const now = Date.now();
    if (args.status === "sent") {
      await ctx.db.patch("reminders", row._id, {
        status: "sent",
        sentAt: now,
        lastError: undefined,
        updatedAt: now,
      });
      return { ok: true };
    }

    await ctx.db.patch("reminders", row._id, {
      status: "failed",
      attempts: row.attempts + 1,
      lastError: sanitizeReminderError(args.error),
      updatedAt: now,
    });
    return { ok: true };
  },
});

export const expireStaleLeases = internalMutation({
  args: {},
  returns: v.object({ expired: v.number() }),
  handler: async (ctx) => {
    const cutoff = Date.now() - STALE_LEASE_MS;
    const rows = await ctx.db
      .query("reminders")
      .withIndex("by_status", (q) => q.eq("status", "sending"))
      .take(STALE_SCAN);

    let expired = 0;
    for (const row of rows) {
      if (row.updatedAt > cutoff) {
        continue;
      }
      const now = Date.now();
      await ctx.db.patch("reminders", row._id, {
        status: "unknown",
        updatedAt: now,
      });
      const errorKey = `reminder:${row.reminderKey}`;
      const existing = await ctx.db
        .query("automationErrors")
        .withIndex("by_key", (q) => q.eq("errorKey", errorKey))
        .unique();
      if (!existing) {
        await ctx.db.insert("automationErrors", {
          errorKey,
          workflowName: "LendLoop reminder lease",
          executionId: row.runId,
          message: sanitizeAutomationMessage(
            `Reminder ${row.reminderKey} was not confirmed`,
          ),
          createdAt: now,
        });
      }
      expired += 1;
    }
    return { expired };
  },
});
