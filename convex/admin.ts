import { v } from "convex/values";
import { appError } from "./lib/auth";
import { internalMutation } from "./lib/functions";
import { roleValidator } from "./lib/validators";

const SET_ROLE_SCAN_LIMIT = 500;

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

    const users = await ctx.db.query("users").take(SET_ROLE_SCAN_LIMIT);
    const matches = users.filter((user) => user.email.toLowerCase() === email);
    if (matches.length === 0) {
      throw appError("NOT_FOUND", "No user with that email.");
    }
    if (matches.length > 1) {
      throw appError("CONFLICT", "More than one user has that email.");
    }

    const user = matches[0]!;
    await ctx.db.patch("users", user._id, { role: args.role });
    await ctx.db.insert("auditLog", {
      actorId: user._id,
      action: "role.changed",
      targetType: "user",
      targetId: user._id,
      reason: "system",
      createdAt: Date.now(),
    });
    return null;
  },
});
