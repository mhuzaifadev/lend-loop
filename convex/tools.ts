import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { appError } from "./lib/auth";
import {
  mineToolDtoValidator,
  publicToolDtoValidator,
  toPublicToolDto,
  toToolCardDto,
  toolCardDtoValidator,
  toolDetailDtoValidator,
  type ToolCardDTO,
} from "./lib/dto";
import { publicQuery, userMutation, userQuery } from "./lib/functions";
import { isToolOwner } from "./lib/permissions";
import { assertTransition } from "./lib/loanState";
import {
  categoryValidator,
  conditionValidator,
  MAX_ACTIVE_LISTINGS,
  TOOL_DESCRIPTION_MAX,
  TOOL_NAME_MAX,
  TOOL_NAME_MIN,
} from "./lib/validators";

const PUBLIC_LIST_LIMIT = 60;
const PUBLIC_CATEGORY_SCAN = 200;
const LIST_PAGE_MAX = 50;
const SEARCH_MAX = 60;
const OWNER_LISTING_SCAN = 80;
const OPEN_LOAN_SCAN = 100;
const APPROVED_RANGE_SCAN = 50;
const PENDING_REQUEST_LIMIT = 100;
const ACTIVE_COUNT_SCAN = 500;

const listAvailabilityValidator = v.union(
  v.literal("all"),
  v.literal("available"),
);

const toolFieldsValidator = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
};

type QueryOrMutationCtx = QueryCtx | MutationCtx;

function normalizeName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < TOOL_NAME_MIN || trimmed.length > TOOL_NAME_MAX) {
    throw appError("INVALID", "Use a name between 3 and 60 characters.");
  }
  return trimmed;
}

function normalizeDescription(description: string): string {
  const trimmed = description.trim();
  if (trimmed.length > TOOL_DESCRIPTION_MAX) {
    throw appError("INVALID", "Keep the description to 280 characters.");
  }
  return trimmed;
}

function clampPageSize(paginationOpts: { numItems: number; cursor: string | null }) {
  return {
    ...paginationOpts,
    numItems: Math.min(Math.max(paginationOpts.numItems, 1), LIST_PAGE_MAX),
  };
}

async function loadOpenRequests(
  ctx: QueryCtx,
  borrowerId: Id<"users">,
): Promise<Map<Id<"tools">, ToolCardDTO["myOpenRequest"]>> {
  const requested = await ctx.db
    .query("loans")
    .withIndex("by_borrower_status", (q) =>
      q.eq("borrowerId", borrowerId).eq("status", "requested"),
    )
    .take(OPEN_LOAN_SCAN);
  const approved = await ctx.db
    .query("loans")
    .withIndex("by_borrower_status", (q) =>
      q.eq("borrowerId", borrowerId).eq("status", "approved"),
    )
    .take(OPEN_LOAN_SCAN);

  const open = new Map<Id<"tools">, ToolCardDTO["myOpenRequest"]>();
  for (const loan of [...requested, ...approved]) {
    if (loan.status === "requested" || loan.status === "approved") {
      open.set(loan.toolId, { loanId: loan._id, status: loan.status });
    }
  }
  return open;
}

async function backOnForTool(
  ctx: QueryCtx,
  tool: Doc<"tools">,
): Promise<string | undefined> {
  if (!tool.currentLoanId) {
    return undefined;
  }
  const loan = await ctx.db.get("loans", tool.currentLoanId);
  return loan?.endDate;
}

async function toCards(
  ctx: QueryCtx,
  tools: Doc<"tools">[],
  viewer: Doc<"users">,
): Promise<ToolCardDTO[]> {
  const openRequests = await loadOpenRequests(ctx, viewer._id);
  const cards: ToolCardDTO[] = [];
  for (const tool of tools) {
    const owner = await ctx.db.get("users", tool.ownerId);
    if (!owner) {
      continue;
    }
    cards.push(
      toToolCardDto({
        tool,
        owner,
        viewerId: viewer._id,
        backOn: await backOnForTool(ctx, tool),
        myOpenRequest: openRequests.get(tool._id),
      }),
    );
  }
  return cards;
}

async function countActiveListings(
  ctx: QueryOrMutationCtx,
  ownerId: Id<"users">,
): Promise<number> {
  const listings = await ctx.db
    .query("tools")
    .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
    .take(OWNER_LISTING_SCAN);
  return listings.filter((tool) => tool.status === "active").length;
}

async function firstLoanForTool(
  ctx: QueryOrMutationCtx,
  toolId: Id<"tools">,
): Promise<Doc<"loans"> | null> {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId))
    .first();
}

async function approvedLoanForTool(
  ctx: QueryOrMutationCtx,
  toolId: Id<"tools">,
): Promise<Doc<"loans"> | null> {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", "approved"),
    )
    .first();
}

async function cancelRequestedLoans(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  cancelledBy: "owner" | "admin",
  now: number,
): Promise<void> {
  const pending = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", "requested"),
    )
    .take(PENDING_REQUEST_LIMIT);

  for (const loan of pending) {
    assertTransition(loan.status, "cancel");
    await ctx.db.patch("loans", loan._id, {
      status: "cancelled",
      cancelledBy,
      cancelledAt: now,
      updatedAt: now,
    });
  }
}

function canSeeRemovedTool(user: Doc<"users">, tool: Doc<"tools">): boolean {
  return isToolOwner(user, tool) || user.role === "admin";
}

export const listPublic = publicQuery({
  args: {
    category: v.optional(categoryValidator),
  },
  returns: v.array(publicToolDtoValidator),
  handler: async (ctx, args) => {
    const category = args.category;
    if (category) {
      const scanned = await ctx.db
        .query("tools")
        .withIndex("by_status_category", (q) =>
          q.eq("status", "active").eq("category", category),
        )
        .order("desc")
        .take(PUBLIC_CATEGORY_SCAN);
      return scanned
        .filter((tool) => tool.availability === "available")
        .slice(0, PUBLIC_LIST_LIMIT)
        .map(toPublicToolDto);
    }

    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_availability", (q) =>
        q.eq("status", "active").eq("availability", "available"),
      )
      .order("desc")
      .take(PUBLIC_LIST_LIMIT);
    return tools.map(toPublicToolDto);
  },
});

export const list = userQuery({
  args: {
    category: v.optional(categoryValidator),
    availability: v.optional(listAvailabilityValidator),
    search: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(toolCardDtoValidator),
  handler: async (ctx, args) => {
    const paginationOpts = clampPageSize(args.paginationOpts);
    const search = args.search?.trim() ?? "";
    if (search.length > SEARCH_MAX) {
      throw appError("INVALID", "That search is too long.");
    }

    const availableOnly = args.availability === "available";
    let pageResult;

    if (search) {
      pageResult = await ctx.db
        .query("tools")
        .withSearchIndex("search_name", (q) =>
          q.search("name", search).eq("status", "active"),
        )
        .paginate(paginationOpts);
    } else if (args.category) {
      const category = args.category;
      pageResult = await ctx.db
        .query("tools")
        .withIndex("by_status_category", (q) =>
          q.eq("status", "active").eq("category", category),
        )
        .order("desc")
        .paginate(paginationOpts);
    } else if (availableOnly) {
      pageResult = await ctx.db
        .query("tools")
        .withIndex("by_status_availability", (q) =>
          q.eq("status", "active").eq("availability", "available"),
        )
        .order("desc")
        .paginate(paginationOpts);
    } else {
      pageResult = await ctx.db
        .query("tools")
        .withIndex("by_status_category", (q) => q.eq("status", "active"))
        .order("desc")
        .paginate(paginationOpts);
    }

    const filtered = pageResult.page.filter((tool) => {
      if (args.category && tool.category !== args.category) {
        return false;
      }
      if (availableOnly && tool.availability !== "available") {
        return false;
      }
      return tool.status === "active";
    });

    return {
      ...pageResult,
      page: await toCards(ctx, filtered, ctx.user),
    };
  },
});

export const counts = userQuery({
  args: {},
  returns: v.object({
    all: v.number(),
    available: v.number(),
    byCategory: v.object({
      power_tools: v.number(),
      hand_tools: v.number(),
      garden: v.number(),
      kitchen: v.number(),
      camping: v.number(),
      cleaning: v.number(),
      ladders: v.number(),
      other: v.number(),
    }),
  }),
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status_category", (q) => q.eq("status", "active"))
      .take(ACTIVE_COUNT_SCAN);

    const byCategory = {
      power_tools: 0,
      hand_tools: 0,
      garden: 0,
      kitchen: 0,
      camping: 0,
      cleaning: 0,
      ladders: 0,
      other: 0,
    };
    let available = 0;
    for (const tool of tools) {
      byCategory[tool.category] += 1;
      if (tool.availability === "available") {
        available += 1;
      }
    }
    return {
      all: tools.length,
      available,
      byCategory,
    };
  },
});

export const get = userQuery({
  args: {
    toolId: v.id("tools"),
  },
  returns: toolDetailDtoValidator,
  handler: async (ctx, args) => {
    const tool = await ctx.db.get("tools", args.toolId);
    if (!tool) {
      throw appError("NOT_FOUND");
    }
    if (tool.status === "removed" && !canSeeRemovedTool(ctx.user, tool)) {
      throw appError("NOT_FOUND");
    }

    const owner = await ctx.db.get("users", tool.ownerId);
    if (!owner) {
      throw appError("NOT_FOUND");
    }

    const openRequests = await loadOpenRequests(ctx, ctx.user._id);
    const approved = await ctx.db
      .query("loans")
      .withIndex("by_tool_status", (q) =>
        q.eq("toolId", tool._id).eq("status", "approved"),
      )
      .take(APPROVED_RANGE_SCAN);

    const card = toToolCardDto({
      tool,
      owner,
      viewerId: ctx.user._id,
      backOn: await backOnForTool(ctx, tool),
      myOpenRequest: openRequests.get(tool._id),
    });

    return {
      ...card,
      upcoming: approved
        .map((loan) => ({ start: loan.startDate, end: loan.endDate }))
        .sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0)),
    };
  },
});

export const mine = userQuery({
  args: {},
  returns: v.array(mineToolDtoValidator),
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.user._id))
      .order("desc")
      .take(OWNER_LISTING_SCAN);

    const cards = await toCards(ctx, tools, ctx.user);
    const byId = new Map(tools.map((tool) => [tool._id, tool]));
    const result = [];
    for (const card of cards) {
      const tool = byId.get(card.id);
      if (!tool) {
        continue;
      }
      const pending = await ctx.db
        .query("loans")
        .withIndex("by_tool_status", (q) =>
          q.eq("toolId", tool._id).eq("status", "requested"),
        )
        .take(PENDING_REQUEST_LIMIT);
      result.push({
        ...card,
        pendingCount: pending.length,
        status: tool.status,
        ...(tool.removedReason ? { removedReason: tool.removedReason } : {}),
      });
    }
    return result;
  },
});

export const create = userMutation({
  args: toolFieldsValidator,
  returns: v.id("tools"),
  handler: async (ctx, args) => {
    const name = normalizeName(args.name);
    const description = normalizeDescription(args.description);
    const activeCount = await countActiveListings(ctx, ctx.user._id);
    if (activeCount >= MAX_ACTIVE_LISTINGS) {
      throw appError("CONFLICT", "You already have 50 listings on the board.");
    }

    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: ctx.user._id,
      name,
      category: args.category,
      condition: args.condition,
      description,
      status: "active",
      availability: "available",
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = userMutation({
  args: {
    toolId: v.id("tools"),
    ...toolFieldsValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const tool = await ctx.db.get("tools", args.toolId);
    if (!tool) {
      throw appError("NOT_FOUND");
    }
    if (!isToolOwner(ctx.user, tool)) {
      throw appError("FORBIDDEN");
    }
    if (tool.status === "removed") {
      throw appError("CONFLICT", "That listing was removed.");
    }

    await ctx.db.patch("tools", tool._id, {
      name: normalizeName(args.name),
      category: args.category,
      condition: args.condition,
      description: normalizeDescription(args.description),
      updatedAt: Date.now(),
    });
    return null;
  },
});

export const remove = userMutation({
  args: {
    toolId: v.id("tools"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const tool = await ctx.db.get("tools", args.toolId);
    if (!tool) {
      throw appError("NOT_FOUND");
    }
    if (!isToolOwner(ctx.user, tool)) {
      throw appError("FORBIDDEN");
    }
    if (tool.status === "removed") {
      throw appError("CONFLICT", "That listing was already removed.");
    }

    const approved = await approvedLoanForTool(ctx, tool._id);
    if (approved) {
      throw appError(
        "CONFLICT",
        "You can delete it once it's back.",
      );
    }

    const now = Date.now();
    await cancelRequestedLoans(ctx, tool._id, "owner", now);

    const anyLoan = await firstLoanForTool(ctx, tool._id);
    if (!anyLoan) {
      await ctx.db.delete("tools", tool._id);
      return null;
    }

    await ctx.db.patch("tools", tool._id, {
      status: "removed",
      removedReason: "Deleted by owner",
      updatedAt: now,
    });
    return null;
  },
});
