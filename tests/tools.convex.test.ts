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

const omar = {
  subject: "user_omar",
  tokenIdentifier: "https://clerk.example|user_omar",
  email: "omar@example.com",
  givenName: "Omar",
  familyName: "Raza",
  name: "Omar Raza",
};

const listing = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "Two batteries and a charger.",
};

async function signIn(
  t: ReturnType<typeof convexTest>,
  identity: typeof sara,
) {
  const asUser = t.withIdentity(identity);
  await asUser.mutation(api.users.ensureMe, {});
  return asUser;
}

describe("tools.listPublic", () => {
  it("returns only id, name, and category to signed-out callers", async () => {
    const t = convexTest(schema, modules);
    const asSara = await signIn(t, sara);
    await asSara.mutation(api.tools.create, listing);

    const tools = await t.query(api.tools.listPublic, {});
    expect(tools).toHaveLength(1);
    expect(Object.keys(tools[0]!).sort()).toEqual(["category", "id", "name"]);
    expect(tools[0]).toEqual({
      id: tools[0]!.id,
      name: "Cordless drill",
      category: "power_tools",
    });
    expect(tools[0]).not.toHaveProperty("owner");
    expect(tools[0]).not.toHaveProperty("availability");
    expect(tools[0]).not.toHaveProperty("email");
  });
});

describe("tools auth", () => {
  it("rejects signed-out list, get, and create", async () => {
    const t = convexTest(schema, modules);
    const asSara = await signIn(t, sara);
    const toolId = await asSara.mutation(api.tools.create, listing);

    try {
      await t.query(api.tools.list, {
        paginationOpts: { numItems: 10, cursor: null },
      });
      throw new Error("expected UNAUTHENTICATED");
    } catch (error) {
      expect(errorCode(error)).toBe("UNAUTHENTICATED");
    }

    try {
      await t.query(api.tools.get, { toolId });
      throw new Error("expected UNAUTHENTICATED");
    } catch (error) {
      expect(errorCode(error)).toBe("UNAUTHENTICATED");
    }

    try {
      await t.mutation(api.tools.create, listing);
      throw new Error("expected UNAUTHENTICATED");
    } catch (error) {
      expect(errorCode(error)).toBe("UNAUTHENTICATED");
    }
  });
});

describe("tools ownership", () => {
  it("rejects update and remove by another user", async () => {
    const t = convexTest(schema, modules);
    const asSara = await signIn(t, sara);
    const asOmar = await signIn(t, omar);
    const toolId = await asSara.mutation(api.tools.create, listing);

    try {
      await asOmar.mutation(api.tools.update, { toolId, ...listing, name: "Stolen drill" });
      throw new Error("expected FORBIDDEN");
    } catch (error) {
      expect(["FORBIDDEN", "NOT_FOUND"]).toContain(errorCode(error));
    }

    try {
      await asOmar.mutation(api.tools.remove, { toolId });
      throw new Error("expected FORBIDDEN");
    } catch (error) {
      expect(["FORBIDDEN", "NOT_FOUND"]).toContain(errorCode(error));
    }

    const stillThere = await asSara.query(api.tools.get, { toolId });
    expect(stillThere.name).toBe("Cordless drill");
  });
});

describe("admin.removeTool", () => {
  it("lets an admin remove a listing and writes a user audit row", async () => {
    const t = convexTest(schema, modules);
    const asSara = await signIn(t, sara);
    const asOmar = await signIn(t, omar);
    const toolId = await asSara.mutation(api.tools.create, listing);

    await t.mutation(internal.admin.setRole, {
      email: "omar@example.com",
      role: "admin",
    });

    await asOmar.mutation(api.admin.removeTool, {
      toolId,
      reason: "Duplicate listing",
    });

    try {
      await asSara.query(api.tools.get, { toolId });
    } catch (error) {
      expect(errorCode(error)).toBe("NOT_FOUND");
    }

    const ownerView = await asSara.query(api.tools.mine, {});
    expect(ownerView[0]?.status).toBe("removed");
    expect(ownerView[0]?.removedReason).toBe("Duplicate listing");

    const audit = await t.run(async (ctx) => {
      return await ctx.db.query("auditLog").take(10);
    });
    const removal = audit.find((row) => row.action === "tool.removed_by_admin");
    expect(removal?.actor).toBe("user");
    expect(removal?.reason).toBe("Duplicate listing");
    expect(removal?.targetId).toBe(toolId);
    const omarUser = await t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "omar@example.com"))
        .unique();
    });
    expect(removal?.actorId).toBe(omarUser?._id);
  });

  it("rejects removeTool from a non-admin", async () => {
    const t = convexTest(schema, modules);
    const asSara = await signIn(t, sara);
    const asOmar = await signIn(t, omar);
    const toolId = await asSara.mutation(api.tools.create, listing);

    try {
      await asOmar.mutation(api.admin.removeTool, {
        toolId,
        reason: "Nope",
      });
      throw new Error("expected FORBIDDEN");
    } catch (error) {
      expect(errorCode(error)).toBe("FORBIDDEN");
    }
  });
});
