import { v } from "convex/values";
import type { UserIdentity } from "convex/server";
import { mutation } from "./_generated/server";
import { appError } from "./lib/auth";
import { toEnsureMeDto, toMeDto } from "./lib/dto";
import { userQuery } from "./lib/functions";
import { roleValidator } from "./lib/validators";

function displayNameFromIdentity(identity: UserIdentity): string {
  const given = identity.givenName?.trim();
  const family = identity.familyName?.trim();
  if (given && family) {
    return `${given} ${family[0]!.toUpperCase()}.`;
  }
  const fullName = identity.name?.trim();
  if (fullName) {
    const parts = fullName.split(/\s+/);
    if (parts.length >= 2) {
      const first = parts[0]!;
      const last = parts[parts.length - 1]!;
      return `${first} ${last[0]!.toUpperCase()}.`;
    }
    return parts[0]!;
  }
  if (given) {
    return given;
  }
  return "Neighbor";
}

export const ensureMe = mutation({
  args: {},
  returns: v.object({
    id: v.id("users"),
    role: roleValidator,
  }),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      throw appError("UNAUTHENTICATED");
    }
    const email = identity.email?.trim().toLowerCase();
    if (!email) {
      throw appError("INVALID", "Your account is missing an email address.");
    }

    const displayName = displayNameFromIdentity(identity);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) =>
        q.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();

    if (existing) {
      await ctx.db.patch("users", existing._id, {
        displayName,
        email,
        clerkUserId: identity.subject,
      });
      const updated = await ctx.db.get("users", existing._id);
      if (!updated) {
        throw appError("NOT_FOUND");
      }
      return toEnsureMeDto(updated);
    }

    const id = await ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      clerkUserId: identity.subject,
      displayName,
      email,
      role: "user",
      isTrustedLender: false,
      createdAt: Date.now(),
    });
    const created = await ctx.db.get("users", id);
    if (!created) {
      throw appError("NOT_FOUND");
    }
    return toEnsureMeDto(created);
  },
});

export const me = userQuery({
  args: {},
  returns: v.object({
    displayName: v.string(),
    role: roleValidator,
    isTrustedLender: v.boolean(),
  }),
  handler: async (ctx) => {
    return toMeDto(ctx.user);
  },
});
