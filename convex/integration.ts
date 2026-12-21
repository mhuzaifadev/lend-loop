import { v } from "convex/values";
import { internalMutation } from "./lib/functions";
import { sanitizeAutomationMessage } from "./lib/integrationText";

const NONCE_TTL_MS = 24 * 60 * 60 * 1000;
const NONCE_CLEANUP_BATCH = 100;

export const consumeNonce = internalMutation({
  args: { requestId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("webhookNonces")
      .withIndex("by_requestId", (q) => q.eq("requestId", args.requestId))
      .unique();
    if (existing) {
      return false;
    }
    await ctx.db.insert("webhookNonces", {
      requestId: args.requestId,
      receivedAt: Date.now(),
    });
    return true;
  },
});

export const recordWorkflowError = internalMutation({
  args: {
    errorKey: v.string(),
    workflowName: v.string(),
    executionId: v.string(),
    nodeName: v.optional(v.string()),
    message: v.string(),
    executionUrl: v.optional(v.string()),
  },
  returns: v.object({
    ok: v.boolean(),
    duplicate: v.optional(v.boolean()),
  }),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationErrors")
      .withIndex("by_key", (q) => q.eq("errorKey", args.errorKey))
      .unique();
    if (existing) {
      return { ok: true, duplicate: true };
    }
    await ctx.db.insert("automationErrors", {
      errorKey: args.errorKey,
      workflowName: args.workflowName.slice(0, 120),
      executionId: args.executionId,
      nodeName: args.nodeName?.slice(0, 120),
      message: sanitizeAutomationMessage(args.message),
      executionUrl: args.executionUrl,
      createdAt: Date.now(),
    });
    return { ok: true };
  },
});

export const cleanupNonces = internalMutation({
  args: {},
  returns: v.object({ deleted: v.number() }),
  handler: async (ctx) => {
    const cutoff = Date.now() - NONCE_TTL_MS;
    const rows = await ctx.db
      .query("webhookNonces")
      .withIndex("by_receivedAt", (q) => q.lt("receivedAt", cutoff))
      .take(NONCE_CLEANUP_BATCH);
    let deleted = 0;
    for (const row of rows) {
      await ctx.db.delete("webhookNonces", row._id);
      deleted += 1;
    }
    return { deleted };
  },
});
