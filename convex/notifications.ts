import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internalMutation } from "./lib/functions";
import { sanitizeReminderError } from "./lib/integrationText";

export async function enqueue(
  ctx: MutationCtx,
  args: {
    loanId: Id<"loans">;
    eventType:
      | "loan.requested"
      | "loan.approved"
      | "loan.declined"
      | "loan.cancelled"
      | "loan.returned";
    recipientRole: "owner" | "borrower";
  },
): Promise<void> {
  const now = Date.now();
  await ctx.db.insert("notificationOutbox", {
    eventId: crypto.randomUUID(),
    loanId: args.loanId,
    eventType: args.eventType,
    recipientRole: args.recipientRole,
    status: "pending",
    attempts: 0,
    createdAt: now,
    updatedAt: now,
  });
}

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
    if (row.status !== "accepted") {
      return { ok: true };
    }

    await ctx.db.patch("notificationOutbox", row._id, {
      status: args.status,
      channel: args.channel,
      lastError:
        args.status === "failed" ? sanitizeReminderError(args.error) : undefined,
      updatedAt: Date.now(),
    });
    return { ok: true };
  },
});
