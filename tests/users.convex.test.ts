import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { api, internal } from "../convex/_generated/api";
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

const sara = {
  subject: "user_sara",
  tokenIdentifier: "https://clerk.example|user_sara",
  email: "sara@example.com",
  givenName: "Sara",
  familyName: "Khan",
  name: "Sara Khan",
};

describe("users.ensureMe and users.me", () => {
  it("creates a users row on first sign-in and returns the default role", async () => {
    const t = convexTest(schema, modules);
    const asSara = t.withIdentity(sara);

    const ensured = await asSara.mutation(api.users.ensureMe, {});
    expect(ensured.role).toBe("user");

    const me = await asSara.query(api.users.me, {});
    expect(me).toEqual({
      displayName: "Sara K.",
      role: "user",
      isTrustedLender: false,
    });
    expect(me).not.toHaveProperty("email");
  });

  it("does not change role or trusted flag on later ensureMe calls", async () => {
    const t = convexTest(schema, modules);
    const asSara = t.withIdentity(sara);
    const first = await asSara.mutation(api.users.ensureMe, {});

    await t.mutation(internal.admin.setRole, {
      email: "sara@example.com",
      role: "admin",
    });
    await t.run(async (ctx) => {
      await ctx.db.patch("users", first.id, { isTrustedLender: true });
    });

    const again = await asSara.mutation(api.users.ensureMe, {});
    expect(again.role).toBe("admin");
    const me = await asSara.query(api.users.me, {});
    expect(me.role).toBe("admin");
    expect(me.isTrustedLender).toBe(true);
  });

  it("rejects anonymous ensureMe and me", async () => {
    const t = convexTest(schema, modules);
    try {
      await t.mutation(api.users.ensureMe, {});
      throw new Error("expected UNAUTHENTICATED");
    } catch (error) {
      expect(errorCode(error)).toBe("UNAUTHENTICATED");
    }
    try {
      await t.query(api.users.me, {});
      throw new Error("expected UNAUTHENTICATED");
    } catch (error) {
      expect(errorCode(error)).toBe("UNAUTHENTICATED");
    }
  });

  it("rejects me when the identity has no users row yet", async () => {
    const t = convexTest(schema, modules);
    const asSara = t.withIdentity(sara);
    try {
      await asSara.query(api.users.me, {});
      throw new Error("expected UNAUTHENTICATED");
    } catch (error) {
      expect(errorCode(error)).toBe("UNAUTHENTICATED");
    }
  });
});

describe("admin.setRole", () => {
  it("changes the role for the matching email", async () => {
    const t = convexTest(schema, modules);
    const asSara = t.withIdentity(sara);
    await asSara.mutation(api.users.ensureMe, {});

    await t.mutation(internal.admin.setRole, {
      email: "Sara@example.com",
      role: "admin",
    });

    const me = await asSara.query(api.users.me, {});
    expect(me.role).toBe("admin");

    const audit = await t.run(async (ctx) => {
      return await ctx.db.query("auditLog").take(5);
    });
    expect(audit).toHaveLength(1);
    expect(audit[0]?.actor).toBe("system");
    expect(audit[0]?.actorId).toBeUndefined();
    expect(audit[0]?.action).toBe("role.changed");
    expect(audit[0]?.targetType).toBe("user");
    const stored = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "sara@example.com"))
        .unique();
    });
    expect(stored?.email).toBe("sara@example.com");
    expect(audit[0]?.targetId).toBe(stored?._id);
  });

  it("returns NOT_FOUND for an unknown email", async () => {
    const t = convexTest(schema, modules);
    try {
      await t.mutation(internal.admin.setRole, {
        email: "missing@example.com",
        role: "admin",
      });
      throw new Error("expected NOT_FOUND");
    } catch (error) {
      expect(errorCode(error)).toBe("NOT_FOUND");
    }
  });
});
