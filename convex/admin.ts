import { v } from "convex/values";
import { appError } from "./lib/auth";
import { adminMutation, internalMutation } from "./lib/functions";
import { assertTransition } from "./lib/loanState";
import { roleValidator } from "./lib/validators";

const PENDING_REQUEST_LIMIT = 100;
const ADMIN_REASON_MAX = 200;

export const setRole = internalMutation({
  args: {
    email: v.string(),
    role: roleValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const email = args.email.trim().toLowerCase();
    if (!email) {
      throw appError("INVALID", "Email is required.");
    }

    const matches = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .take(2);
    if (matches.length === 0) {
      throw appError("NOT_FOUND", "No user with that email.");
    }
    if (matches.length > 1) {
      throw appError("CONFLICT", "More than one user has that email.");
    }

    const user = matches[0]!;
    await ctx.db.patch("users", user._id, { role: args.role });
    await ctx.db.insert("auditLog", {
      actor: "system",
      action: "role.changed",
      targetType: "user",
      targetId: user._id,
      createdAt: Date.now(),
    });
    return null;
  },
});

export const removeTool = adminMutation({
  args: {
    toolId: v.id("tools"),
    reason: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reason = args.reason.trim();
    if (!reason) {
      throw appError("INVALID", "A reason is required.");
    }
    if (reason.length > ADMIN_REASON_MAX) {
      throw appError("INVALID", "That reason is too long.");
    }

    const tool = await ctx.db.get("tools", args.toolId);
    if (!tool) {
      throw appError("NOT_FOUND");
    }
    if (tool.status === "removed") {
      throw appError("CONFLICT", "That listing is already removed.");
    }

    const now = Date.now();
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", tool._id).eq("status", "requested"),
      )
      .take(PENDING_REQUEST_LIMIT);

    for (const loan of pending) {
      assertTransition(loan.status, "cancel");
      await ctx.db.patch("loans", loan._id, {
        status: "cancelled",
        cancelledBy: "admin",
        cancelledAt: now,
        updatedAt: now,
      });
    }

    await ctx.db.patch("tools", tool._id, {
      status: "removed",
      removedReason: reason,
      updatedAt: now,
    });
    await ctx.db.insert("auditLog", {
      actor: "user",
      actorId: ctx.user._id,
      action: "tool.removed_by_admin",
      targetType: "tool",
      targetId: tool._id,
      reason,
      createdAt: now,
    });
    return null;
  },
});
