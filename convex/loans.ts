import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { env, type MutationCtx, type QueryCtx } from "./_generated/server";
import { appError } from "./lib/auth";
import {
  addIsoDays,
  compareIsoDates,
  DEFAULT_APP_TIMEZONE,
  isValidLoanRange,
  rangesOverlap,
  today,
} from "./lib/dates";
import {
  attentionDtoValidator,
  agendaItemDtoValidator,
  loanCountsDtoValidator,
  loanDtoValidator,
  toLoanDto,
  type LoanDTO,
} from "./lib/dto";
import { userMutation, userQuery } from "./lib/functions";
import { assertTransition } from "./lib/loanState";
import { assertCan, isToolOwner, loanRoleOf } from "./lib/permissions";
import {
  DECLINE_REASON_MAX,
  HANDOFF_NOTE_MAX,
  LOAN_NOTE_MAX,
  type CancelledBy,
  type LoanStatus,
} from "./lib/validators";
import { enqueue } from "./notifications";

const LOAN_LIST_LIMIT = 100;
const TOOL_LOAN_SCAN = 100;
const LISTING_SCAN = 80;
const ACTIVITY_SCAN = 40;
const AGENDA_DAYS_MAX = 31;

type QueryOrMutationCtx = QueryCtx | MutationCtx;

function appToday(): string {
  const timeZone = env.APP_TIMEZONE?.trim() || DEFAULT_APP_TIMEZONE;
  return today(timeZone, Date.now());
}

function normalizeOptionalText(
  value: string | undefined,
  max: number,
  tooLong: string,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.length > max) {
    throw appError("INVALID", tooLong);
  }
  return trimmed;
}

async function loadVisibleLoan(
  ctx: QueryOrMutationCtx,
  loanId: Id<"loans">,
  user: Doc<"users">,
): Promise<Doc<"loans">> {
  const loan = await ctx.db.get("loans", loanId);
  if (!loan || !loanRoleOf(user, loan)) {
    throw appError("NOT_FOUND");
  }
  return loan;
}

async function loansForToolStatus(
  ctx: QueryOrMutationCtx,
  toolId: Id<"tools">,
  status: LoanStatus,
): Promise<Doc<"loans">[]> {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) =>
      q.eq("toolId", toolId).eq("status", status),
    )
    .take(TOOL_LOAN_SCAN);
}

async function overlappingApproved(
  ctx: QueryOrMutationCtx,
  toolId: Id<"tools">,
  startDate: string,
  endDate: string,
  exceptLoanId?: Id<"loans">,
): Promise<Doc<"loans"> | null> {
  const approved = await loansForToolStatus(ctx, toolId, "approved");
  return (
    approved.find(
      (loan) =>
        loan._id !== exceptLoanId &&
        rangesOverlap(startDate, endDate, loan.startDate, loan.endDate),
    ) ?? null
  );
}

async function toLoanDtos(
  ctx: QueryCtx,
  loans: Doc<"loans">[],
  viewer: Doc<"users">,
): Promise<LoanDTO[]> {
  const todayIso = appToday();
  const result: LoanDTO[] = [];
  for (const loan of loans) {
    const viewerRole = loanRoleOf(viewer, loan);
    if (!viewerRole) {
      continue;
    }
    const owner = await ctx.db.get("users", loan.ownerId);
    const borrower = await ctx.db.get("users", loan.borrowerId);
    if (!owner || !borrower) {
      continue;
    }
    const tool = await ctx.db.get("tools", loan.toolId);
    const outbox = await ctx.db
      .query("notificationOutbox")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(ACTIVITY_SCAN);
    const reminders = await ctx.db
      .query("reminders")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(ACTIVITY_SCAN);
    result.push(
      toLoanDto({
        loan,
        owner,
        borrower,
        category: tool?.category ?? "other",
        viewerRole,
        todayIso,
        outbox,
        reminders,
      }),
    );
  }
  return result;
}

async function loansByBorrowerStatus(
  ctx: QueryCtx,
  borrowerId: Id<"users">,
  status: LoanStatus,
): Promise<Doc<"loans">[]> {
  return await ctx.db
    .query("loans")
    .withIndex("by_borrower_status", (q) =>
      q.eq("borrowerId", borrowerId).eq("status", status),
    )
    .take(LOAN_LIST_LIMIT);
}

async function loansByOwnerStatus(
  ctx: QueryCtx,
  ownerId: Id<"users">,
  status: LoanStatus,
): Promise<Doc<"loans">[]> {
  return await ctx.db
    .query("loans")
    .withIndex("by_owner_status", (q) =>
      q.eq("ownerId", ownerId).eq("status", status),
    )
    .take(LOAN_LIST_LIMIT);
}

export async function cancelRequestedLoansForTool(
  ctx: MutationCtx,
  toolId: Id<"tools">,
  cancelledBy: Extract<CancelledBy, "owner" | "admin">,
  now: number,
): Promise<void> {
  const pending = await loansForToolStatus(ctx, toolId, "requested");
  for (const loan of pending) {
    assertTransition(loan.status, "cancel");
    await ctx.db.patch("loans", loan._id, {
      status: "cancelled",
      cancelledBy,
      cancelledAt: now,
      updatedAt: now,
    });
    await enqueue(ctx, {
      loanId: loan._id,
      eventType: "loan.cancelled",
      recipientRole: "borrower",
    });
  }
}

export const request = userMutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  returns: v.id("loans"),
  handler: async (ctx, args) => {
    const tool = await ctx.db.get("tools", args.toolId);
    if (!tool || tool.status !== "active") {
      throw appError("NOT_FOUND");
    }
    if (isToolOwner(ctx.user, tool)) {
      throw appError("INVALID", "You can't request your own tool.");
    }

    const todayIso = appToday();
    if (!isValidLoanRange(args.startDate, args.endDate, todayIso)) {
      throw appError(
        "INVALID",
        "Pick a start date of today or later, and keep the loan to 14 days.",
      );
    }

    const existing = await ctx.db
      .query("loans")
      .withIndex("by_borrower_status", (q) =>
        q.eq("borrowerId", ctx.user._id).eq("status", "requested"),
      )
      .take(LOAN_LIST_LIMIT);
    if (existing.some((loan) => loan.toolId === tool._id)) {
      throw appError("CONFLICT", "You already have a request open for this tool.");
    }

    if (await overlappingApproved(ctx, tool._id, args.startDate, args.endDate)) {
      throw appError("CONFLICT", "Those dates are already taken.");
    }

    const now = Date.now();
    const note = normalizeOptionalText(
      args.note,
      LOAN_NOTE_MAX,
      "Keep the note to 280 characters.",
    );
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: ctx.user._id,
      toolName: tool.name,
      startDate: args.startDate,
      endDate: args.endDate,
      ...(note ? { note } : {}),
      status: "requested",
      createdAt: now,
      updatedAt: now,
    });
    await enqueue(ctx, {
      loanId,
      eventType: "loan.requested",
      recipientRole: "owner",
    });
    return loanId;
  },
});

export const cancel = userMutation({
  args: {
    loanId: v.id("loans"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const loan = await loadVisibleLoan(ctx, args.loanId, ctx.user);
    const role = assertCan("cancel", ctx.user, loan);
    assertTransition(loan.status, "cancel");

    const todayIso = appToday();
    if (loan.status === "requested") {
      if (role !== "borrower") {
        throw appError("FORBIDDEN");
      }
    } else if (loan.status === "approved") {
      if (compareIsoDates(todayIso, loan.startDate) >= 0) {
        throw appError("CONFLICT", "This loan has already started.");
      }
    }

    const cancelledBy: CancelledBy = role === "owner" ? "owner" : "borrower";
    const now = Date.now();
    await ctx.db.patch("loans", loan._id, {
      status: "cancelled",
      cancelledBy,
      cancelledAt: now,
      updatedAt: now,
    });
    await enqueue(ctx, {
      loanId: loan._id,
      eventType: "loan.cancelled",
      recipientRole: cancelledBy === "borrower" ? "owner" : "borrower",
    });
    return null;
  },
});

export const approve = userMutation({
  args: {
    loanId: v.id("loans"),
    handoffNote: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const loan = await loadVisibleLoan(ctx, args.loanId, ctx.user);
    assertCan("approve", ctx.user, loan);
    assertTransition(loan.status, "approve");

    const tool = await ctx.db.get("tools", loan.toolId);
    if (!tool || tool.status !== "active") {
      throw appError("NOT_FOUND");
    }

    if (
      await overlappingApproved(
        ctx,
        loan.toolId,
        loan.startDate,
        loan.endDate,
        loan._id,
      )
    ) {
      throw appError("CONFLICT", "Those dates are already taken.");
    }

    const todayIso = appToday();
    const now = Date.now();
    const handoffNote = normalizeOptionalText(
      args.handoffNote,
      HANDOFF_NOTE_MAX,
      "Keep pickup details to 200 characters.",
    );

    await ctx.db.patch("loans", loan._id, {
      status: "approved",
      decidedAt: now,
      updatedAt: now,
      ...(handoffNote ? { handoffNote } : {}),
    });

    if (compareIsoDates(loan.startDate, todayIso) <= 0) {
      await ctx.db.patch("tools", tool._id, {
        availability: "on_loan",
        currentLoanId: loan._id,
        updatedAt: now,
      });
    }

    const pending = await loansForToolStatus(ctx, loan.toolId, "requested");
    for (const other of pending) {
      if (other._id === loan._id) {
        continue;
      }
      if (!rangesOverlap(loan.startDate, loan.endDate, other.startDate, other.endDate)) {
        continue;
      }
      assertTransition(other.status, "cancel");
      await ctx.db.patch("loans", other._id, {
        status: "cancelled",
        cancelledBy: "system",
        cancelledAt: now,
        updatedAt: now,
      });
      await enqueue(ctx, {
        loanId: other._id,
        eventType: "loan.cancelled",
        recipientRole: "borrower",
      });
    }

    await enqueue(ctx, {
      loanId: loan._id,
      eventType: "loan.approved",
      recipientRole: "borrower",
    });
    return null;
  },
});

export const decline = userMutation({
  args: {
    loanId: v.id("loans"),
    reason: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const loan = await loadVisibleLoan(ctx, args.loanId, ctx.user);
    assertCan("decline", ctx.user, loan);
    assertTransition(loan.status, "decline");

    const reason = normalizeOptionalText(
      args.reason,
      DECLINE_REASON_MAX,
      "Keep the reason to 200 characters.",
    );
    const now = Date.now();
    await ctx.db.patch("loans", loan._id, {
      status: "declined",
      decidedAt: now,
      updatedAt: now,
      ...(reason ? { declineReason: reason } : {}),
    });
    await enqueue(ctx, {
      loanId: loan._id,
      eventType: "loan.declined",
      recipientRole: "borrower",
    });
    return null;
  },
});

export const markReturned = userMutation({
  args: {
    loanId: v.id("loans"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const loan = await loadVisibleLoan(ctx, args.loanId, ctx.user);
    assertCan("markReturned", ctx.user, loan);
    assertTransition(loan.status, "markReturned");

    const now = Date.now();
    await ctx.db.patch("loans", loan._id, {
      status: "returned",
      returnedAt: now,
      updatedAt: now,
    });

    const tool = await ctx.db.get("tools", loan.toolId);
    if (tool && tool.currentLoanId === loan._id) {
      await ctx.db.patch("tools", tool._id, {
        availability: "available",
        currentLoanId: undefined,
        updatedAt: now,
      });
    } else if (tool && tool.availability === "on_loan") {
      const stillOut = (await loansForToolStatus(ctx, tool._id, "approved")).find(
        (other) =>
          other._id !== loan._id &&
          compareIsoDates(other.startDate, appToday()) <= 0,
      );
      if (!stillOut) {
        await ctx.db.patch("tools", tool._id, {
          availability: "available",
          currentLoanId: undefined,
          updatedAt: now,
        });
      }
    }

    await enqueue(ctx, {
      loanId: loan._id,
      eventType: "loan.returned",
      recipientRole: "borrower",
    });
    return null;
  },
});

export const myRequests = userQuery({
  args: {
    filter: v.union(v.literal("open"), v.literal("past")),
  },
  returns: v.array(loanDtoValidator),
  handler: async (ctx, args) => {
    const statuses: LoanStatus[] =
      args.filter === "open"
        ? ["requested", "approved"]
        : ["declined", "cancelled", "returned"];
    const loans: Doc<"loans">[] = [];
    for (const status of statuses) {
      loans.push(...(await loansByBorrowerStatus(ctx, ctx.user._id, status)));
    }
    loans.sort((a, b) => b.createdAt - a.createdAt);
    return await toLoanDtos(ctx, loans, ctx.user);
  },
});

export const incoming = userQuery({
  args: {
    filter: v.union(
      v.literal("pending"),
      v.literal("active"),
      v.literal("past"),
    ),
  },
  returns: v.array(loanDtoValidator),
  handler: async (ctx, args) => {
    const statuses: LoanStatus[] =
      args.filter === "pending"
        ? ["requested"]
        : args.filter === "active"
          ? ["approved"]
          : ["declined", "cancelled", "returned"];
    const loans: Doc<"loans">[] = [];
    for (const status of statuses) {
      loans.push(...(await loansByOwnerStatus(ctx, ctx.user._id, status)));
    }
    loans.sort((a, b) => b.createdAt - a.createdAt);
    return await toLoanDtos(ctx, loans, ctx.user);
  },
});

export const get = userQuery({
  args: {
    loanId: v.id("loans"),
  },
  returns: v.union(loanDtoValidator, v.null()),
  handler: async (ctx, args) => {
    const loan = await ctx.db.get("loans", args.loanId);
    if (!loan || !loanRoleOf(ctx.user, loan)) {
      return null;
    }
    const [dto] = await toLoanDtos(ctx, [loan], ctx.user);
    return dto ?? null;
  },
});

export const counts = userQuery({
  args: {},
  returns: loanCountsDtoValidator,
  handler: async (ctx) => {
    const todayIso = appToday();
    const incomingPending = (
      await loansByOwnerStatus(ctx, ctx.user._id, "requested")
    ).length;
    const approvedOwned = await loansByOwnerStatus(ctx, ctx.user._id, "approved");
    const approvedBorrowed = await loansByBorrowerStatus(
      ctx,
      ctx.user._id,
      "approved",
    );

    let lentOut = 0;
    let lentOverdue = 0;
    for (const loan of approvedOwned) {
      if (compareIsoDates(loan.endDate, todayIso) < 0) {
        lentOverdue += 1;
      } else if (compareIsoDates(loan.startDate, todayIso) <= 0) {
        lentOut += 1;
      }
    }

    const upcomingPickups = approvedBorrowed
      .filter((loan) => compareIsoDates(loan.startDate, todayIso) >= 0)
      .sort((a, b) => compareIsoDates(a.startDate, b.startDate));

    const listings = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.user._id))
      .take(LISTING_SCAN);
    const activeListings = listings.filter((tool) => tool.status === "active");

    return {
      incomingPending,
      lentOut,
      lentOverdue,
      borrowingActive: approvedBorrowed.length,
      ...(upcomingPickups[0] ? { nextPickup: upcomingPickups[0].startDate } : {}),
      listingsActive: activeListings.length,
      listingsAvailable: activeListings.filter(
        (tool) => tool.availability === "available",
      ).length,
    };
  },
});

export const attention = userQuery({
  args: {},
  returns: attentionDtoValidator,
  handler: async (ctx) => {
    const todayIso = appToday();
    const pending = await loansByOwnerStatus(ctx, ctx.user._id, "requested");
    const incoming = [];
    for (const loan of pending) {
      const [dto] = await toLoanDtos(ctx, [loan], ctx.user);
      if (!dto) {
        continue;
      }
      incoming.push({
        loan: dto,
        overlapsApproved: Boolean(
          await overlappingApproved(
            ctx,
            loan.toolId,
            loan.startDate,
            loan.endDate,
          ),
        ),
      });
    }

    const approvedOwned = await loansByOwnerStatus(ctx, ctx.user._id, "approved");
    const overdue = [];
    for (const loan of approvedOwned) {
      if (compareIsoDates(loan.endDate, todayIso) >= 0) {
        continue;
      }
      const [dto] = await toLoanDtos(ctx, [loan], ctx.user);
      if (!dto) {
        continue;
      }
      const reminders = await ctx.db
        .query("reminders")
        .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
        .order("desc")
        .take(ACTIVITY_SCAN);
      const lastSent = reminders
        .filter((row) => row.status === "sent" && row.sentAt)
        .sort((a, b) => (b.sentAt ?? 0) - (a.sentAt ?? 0))[0];
      overdue.push({
        loan: dto,
        ...(lastSent?.sentAt ? { lastReminderAt: lastSent.sentAt } : {}),
      });
    }

    const approvedBorrowed = await loansByBorrowerStatus(
      ctx,
      ctx.user._id,
      "approved",
    );
    const next = approvedBorrowed
      .filter((loan) => compareIsoDates(loan.startDate, todayIso) >= 0)
      .sort((a, b) => compareIsoDates(a.startDate, b.startDate))[0];
    const nextPickup = next
      ? (await toLoanDtos(ctx, [next], ctx.user))[0]
      : undefined;

    return {
      incoming,
      overdue,
      ...(nextPickup ? { nextPickup } : {}),
    };
  },
});

export const agenda = userQuery({
  args: {
    days: v.number(),
  },
  returns: v.array(agendaItemDtoValidator),
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.days) || args.days < 1 || args.days > AGENDA_DAYS_MAX) {
      throw appError("INVALID", "Choose between 1 and 31 days.");
    }
    const todayIso = appToday();
    const lastIso = addIsoDays(todayIso, args.days);
    const owned = await loansByOwnerStatus(ctx, ctx.user._id, "approved");
    const borrowed = await loansByBorrowerStatus(ctx, ctx.user._id, "approved");
    const seen = new Set<string>();
    const loans: Doc<"loans">[] = [];
    for (const loan of [...owned, ...borrowed]) {
      if (seen.has(loan._id)) {
        continue;
      }
      seen.add(loan._id);
      loans.push(loan);
    }

    const items: Array<{
      kind: "pickup" | "return";
      date: string;
      loan: LoanDTO;
    }> = [];
    for (const loan of loans) {
      const [dto] = await toLoanDtos(ctx, [loan], ctx.user);
      if (!dto) {
        continue;
      }
      if (
        compareIsoDates(loan.startDate, todayIso) >= 0 &&
        compareIsoDates(loan.startDate, lastIso) <= 0
      ) {
        items.push({ kind: "pickup", date: loan.startDate, loan: dto });
      }
      if (
        compareIsoDates(loan.endDate, todayIso) >= 0 &&
        compareIsoDates(loan.endDate, lastIso) <= 0
      ) {
        items.push({ kind: "return", date: loan.endDate, loan: dto });
      }
    }
    items.sort((a, b) => {
      const byDate = compareIsoDates(a.date, b.date);
      if (byDate !== 0) {
        return byDate;
      }
      return a.kind === "pickup" ? -1 : 1;
    });
    return items;
  },
});
