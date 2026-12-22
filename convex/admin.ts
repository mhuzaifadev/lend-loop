import { paginationOptsValidator, paginationResultValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { env, type QueryCtx } from "./_generated/server";
import { appError } from "./lib/auth";
import {
  compareIsoDates,
  DEFAULT_APP_TIMEZONE,
  today,
} from "./lib/dates";
import {
  notificationActivity,
  notificationStillApplies,
  reminderActivity,
} from "./lib/automation";
import {
  adminAuditDtoValidator,
  adminCountsDtoValidator,
  adminLenderDtoValidator,
  adminLoanDtoValidator,
  adminToolDtoValidator,
  automationLogDtoValidator,
  automationLogKindValidator,
  loanDisplayState,
  toAdminToolDto,
  type AdminAuditDTO,
  type AdminLenderDTO,
  type AdminLoanDTO,
  type AdminToolDTO,
  type AutomationLogDTO,
} from "./lib/dto";
import { adminMutation, adminQuery, internalMutation } from "./lib/functions";
import { requeueFailedOutbox } from "./notifications";
import {
  ADMIN_REASON_MAX,
  ADMIN_SEARCH_MAX,
  adminLoanFilterValidator,
  roleValidator,
  toolStatusValidator,
  type AdminLoanFilter,
} from "./lib/validators";
import { cancelRequestedLoansForTool } from "./loans";

const LIST_PAGE_MAX = 50;
const TOOL_SCAN = 500;
const LOAN_SCAN = 500;
const OWNER_LOAN_SCAN = 100;
const REMINDER_SCAN = 20;
const OPEN_ISSUE_SCAN = 200;

function appToday(): string {
  const timeZone = env.APP_TIMEZONE?.trim() || DEFAULT_APP_TIMEZONE;
  return today(timeZone, Date.now());
}

function clampPageSize(paginationOpts: { numItems: number; cursor: string | null }) {
  return {
    ...paginationOpts,
    numItems: Math.min(Math.max(paginationOpts.numItems, 1), LIST_PAGE_MAX),
  };
}

function normalizeSearch(search: string | undefined): string {
  const trimmed = search?.trim() ?? "";
  if (trimmed.length > ADMIN_SEARCH_MAX) {
    throw appError("INVALID", "That search is too long.");
  }
  return trimmed;
}

function matchesLoanFilter(
  loan: Doc<"loans">,
  filter: AdminLoanFilter | undefined,
  todayIso: string,
): boolean {
  if (!filter) {
    return true;
  }
  switch (filter) {
    case "requested":
      return loan.status === "requested";
    case "approved":
      return (
        loan.status === "approved" && compareIsoDates(loan.endDate, todayIso) >= 0
      );
    case "overdue":
      return (
        loan.status === "approved" && compareIsoDates(loan.endDate, todayIso) < 0
      );
    case "closed":
      return (
        loan.status === "declined" ||
        loan.status === "cancelled" ||
        loan.status === "returned"
      );
    default: {
      const exhaustive: never = filter;
      return exhaustive;
    }
  }
}

async function lastReminderAt(
  ctx: QueryCtx,
  loanId: Id<"loans">,
): Promise<number | undefined> {
  const reminders = await ctx.db
    .query("reminders")
    .withIndex("by_loan", (q) => q.eq("loanId", loanId))
    .order("desc")
    .take(REMINDER_SCAN);
  let latest: number | undefined;
  for (const reminder of reminders) {
    if (reminder.status !== "sent" || reminder.sentAt === undefined) {
      continue;
    }
    if (latest === undefined || reminder.sentAt > latest) {
      latest = reminder.sentAt;
    }
  }
  return latest;
}

async function toAdminLoans(
  ctx: QueryCtx,
  loans: Doc<"loans">[],
  todayIso: string,
): Promise<AdminLoanDTO[]> {
  const rows: AdminLoanDTO[] = [];
  for (const loan of loans) {
    const owner = await ctx.db.get("users", loan.ownerId);
    const borrower = await ctx.db.get("users", loan.borrowerId);
    if (!owner || !borrower) {
      continue;
    }
    const reminderAt = await lastReminderAt(ctx, loan._id);
    rows.push({
      id: loan._id,
      toolName: loan.toolName,
      ownerName: owner.displayName,
      borrowerName: borrower.displayName,
      startDate: loan.startDate,
      endDate: loan.endDate,
      status: loan.status,
      displayState: loanDisplayState(loan, todayIso),
      ...(reminderAt !== undefined ? { lastReminderAt: reminderAt } : {}),
    });
  }
  return rows;
}

async function toAdminTools(
  ctx: QueryCtx,
  tools: Doc<"tools">[],
): Promise<AdminToolDTO[]> {
  const rows: AdminToolDTO[] = [];
  for (const tool of tools) {
    const owner = await ctx.db.get("users", tool.ownerId);
    if (!owner) {
      continue;
    }
    rows.push(toAdminToolDto(tool, owner));
  }
  return rows;
}

async function auditTargetLabel(
  ctx: QueryCtx,
  row: Doc<"auditLog">,
): Promise<string> {
  switch (row.targetType) {
    case "tool": {
      const toolId = ctx.db.normalizeId("tools", row.targetId);
      if (!toolId) {
        return "Listing";
      }
      const tool = await ctx.db.get("tools", toolId);
      return tool?.name ?? "Listing";
    }
    case "user": {
      const userId = ctx.db.normalizeId("users", row.targetId);
      if (!userId) {
        return "Neighbor";
      }
      const user = await ctx.db.get("users", userId);
      return user?.displayName ?? "Neighbor";
    }
    case "notification": {
      const outboxId = ctx.db.normalizeId("notificationOutbox", row.targetId);
      if (!outboxId) {
        return "Email";
      }
      const outbox = await ctx.db.get("notificationOutbox", outboxId);
      if (!outbox) {
        return "Email";
      }
      const loan = await ctx.db.get("loans", outbox.loanId);
      return loan?.toolName ?? "Email";
    }
    case "automation_error": {
      const errorId = ctx.db.normalizeId("automationErrors", row.targetId);
      if (!errorId) {
        return "Automation error";
      }
      const error = await ctx.db.get("automationErrors", errorId);
      return error?.workflowName ?? "Automation error";
    }
    default: {
      const exhaustive: never = row.targetType;
      return exhaustive;
    }
  }
}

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

export const listTools = adminQuery({
  args: {
    status: v.optional(toolStatusValidator),
    search: v.optional(v.string()),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(adminToolDtoValidator),
  handler: async (ctx, args) => {
    const paginationOpts = clampPageSize(args.paginationOpts);
    const search = normalizeSearch(args.search);

    let pageResult;
    if (search && args.status) {
      pageResult = await ctx.db
        .query("tools")
        .withSearchIndex("search_name", (q) =>
          q.search("name", search).eq("status", args.status!),
        )
        .paginate(paginationOpts);
    } else if (args.status) {
      pageResult = await ctx.db
        .query("tools")
        .withIndex("by_status_category", (q) => q.eq("status", args.status!))
        .order("desc")
        .paginate(paginationOpts);
    } else {
      pageResult = await ctx.db
        .query("tools")
        .order("desc")
        .paginate(paginationOpts);
    }

    const needle = search.toLowerCase();
    const filtered = pageResult.page.filter((tool) => {
      if (args.status && tool.status !== args.status) {
        return false;
      }
      if (needle && !tool.name.toLowerCase().includes(needle)) {
        return false;
      }
      return true;
    });

    return {
      ...pageResult,
      page: await toAdminTools(ctx, filtered),
    };
  },
});

export const listLoans = adminQuery({
  args: {
    status: v.optional(adminLoanFilterValidator),
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(adminLoanDtoValidator),
  handler: async (ctx, args) => {
    const paginationOpts = clampPageSize(args.paginationOpts);
    const todayIso = appToday();

    let pageResult;
    if (args.status === "requested") {
      pageResult = await ctx.db
        .query("loans")
        .withIndex("by_status_endDate", (q) => q.eq("status", "requested"))
        .order("desc")
        .paginate(paginationOpts);
    } else if (args.status === "approved") {
      pageResult = await ctx.db
        .query("loans")
        .withIndex("by_status_endDate", (q) =>
          q.eq("status", "approved").gte("endDate", todayIso),
        )
        .order("desc")
        .paginate(paginationOpts);
    } else if (args.status === "overdue") {
      pageResult = await ctx.db
        .query("loans")
        .withIndex("by_status_endDate", (q) =>
          q.eq("status", "approved").lt("endDate", todayIso),
        )
        .order("desc")
        .paginate(paginationOpts);
    } else {
      pageResult = await ctx.db
        .query("loans")
        .order("desc")
        .paginate(paginationOpts);
    }

    const filtered = pageResult.page.filter((loan) =>
      matchesLoanFilter(loan, args.status, todayIso),
    );

    return {
      ...pageResult,
      page: await toAdminLoans(ctx, filtered, todayIso),
    };
  },
});

export const listLenders = adminQuery({
  args: {
    search: v.optional(v.string()),
  },
  returns: v.array(adminLenderDtoValidator),
  handler: async (ctx, args) => {
    const search = normalizeSearch(args.search).toLowerCase();
    const tools = await ctx.db.query("tools").take(TOOL_SCAN);
    const ownerIds = new Set<Id<"users">>();
    const activeByOwner = new Map<Id<"users">, number>();
    for (const tool of tools) {
      ownerIds.add(tool.ownerId);
      if (tool.status === "active") {
        activeByOwner.set(
          tool.ownerId,
          (activeByOwner.get(tool.ownerId) ?? 0) + 1,
        );
      }
    }

    const lenders: AdminLenderDTO[] = [];
    for (const ownerId of ownerIds) {
      const owner = await ctx.db.get("users", ownerId);
      if (!owner) {
        continue;
      }
      if (search && !owner.displayName.toLowerCase().includes(search)) {
        continue;
      }
      const returned = await ctx.db
        .query("loans")
        .withIndex("by_owner_status", (q) =>
          q.eq("ownerId", ownerId).eq("status", "returned"),
        )
        .take(OWNER_LOAN_SCAN);
      lenders.push({
        userId: owner._id,
        displayName: owner.displayName,
        activeListings: activeByOwner.get(ownerId) ?? 0,
        completedLoans: returned.length,
        isTrustedLender: owner.isTrustedLender,
      });
    }

    lenders.sort((a, b) => a.displayName.localeCompare(b.displayName));
    return lenders;
  },
});

export const listAuditLog = adminQuery({
  args: {
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(adminAuditDtoValidator),
  handler: async (ctx, args) => {
    const paginationOpts = clampPageSize(args.paginationOpts);
    const pageResult = await ctx.db
      .query("auditLog")
      .order("desc")
      .paginate(paginationOpts);

    const page: AdminAuditDTO[] = [];
    for (const row of pageResult.page) {
      let actorName = "System";
      if (row.actor === "user" && row.actorId) {
        const actor = await ctx.db.get("users", row.actorId);
        actorName = actor?.displayName ?? "Admin";
      }
      page.push({
        id: row._id,
        action: row.action,
        actorName,
        targetType: row.targetType,
        targetLabel: await auditTargetLabel(ctx, row),
        createdAt: row.createdAt,
        ...(row.reason ? { reason: row.reason } : {}),
      });
    }

    return {
      ...pageResult,
      page,
    };
  },
});

export const counts = adminQuery({
  args: {},
  returns: adminCountsDtoValidator,
  handler: async (ctx) => {
    const todayIso = appToday();
    const tools = await ctx.db.query("tools").take(TOOL_SCAN);
    const loans = await ctx.db.query("loans").take(LOAN_SCAN);

    let listings = 0;
    let listingsRemoved = 0;
    for (const tool of tools) {
      if (tool.status === "active") {
        listings += 1;
      } else {
        listingsRemoved += 1;
      }
    }

    let activeLoans = 0;
    let overdue = 0;
    let requestsWaiting = 0;
    for (const loan of loans) {
      if (loan.status === "requested") {
        requestsWaiting += 1;
      }
      if (loan.status === "approved") {
        activeLoans += 1;
        if (compareIsoDates(loan.endDate, todayIso) < 0) {
          overdue += 1;
        }
      }
    }

    const recentErrors = await ctx.db
      .query("automationErrors")
      .withIndex("by_created")
      .order("desc")
      .take(OPEN_ISSUE_SCAN);
    let openIssues = 0;
    for (const error of recentErrors) {
      if (error.resolvedAt === undefined) {
        openIssues += 1;
      }
    }

    return {
      activeLoans,
      overdue,
      listings,
      listingsRemoved,
      requestsWaiting,
      openIssues,
    };
  },
});

export const setTrustedLender = adminMutation({
  args: {
    userId: v.id("users"),
    trusted: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const user = await ctx.db.get("users", args.userId);
    if (!user) {
      throw appError("NOT_FOUND");
    }
    if (user.isTrustedLender === args.trusted) {
      return null;
    }

    const now = Date.now();
    if (args.trusted) {
      await ctx.db.patch("users", user._id, {
        isTrustedLender: true,
        trustedAt: now,
      });
    } else {
      await ctx.db.patch("users", user._id, {
        isTrustedLender: false,
        trustedAt: undefined,
      });
    }

    await ctx.db.insert("auditLog", {
      actor: "user",
      actorId: ctx.user._id,
      action: args.trusted ? "user.trusted_set" : "user.trusted_unset",
      targetType: "user",
      targetId: user._id,
      createdAt: now,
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
    await cancelRequestedLoansForTool(ctx, tool._id, "admin", now);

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

function safeExecutionUrl(url: string | undefined): string | undefined {
  if (!url) {
    return undefined;
  }
  if (url.startsWith("https://") || url.startsWith("http://")) {
    return url;
  }
  return undefined;
}

async function loanSummary(
  ctx: QueryCtx,
  loanId: Id<"loans">,
): Promise<{ toolName: string; detail: string; loan: Doc<"loans"> | null }> {
  const loan = await ctx.db.get("loans", loanId);
  if (!loan) {
    return { toolName: "Loan", detail: "That loan is no longer here.", loan: null };
  }
  const owner = await ctx.db.get("users", loan.ownerId);
  const borrower = await ctx.db.get("users", loan.borrowerId);
  const ownerName = owner?.displayName ?? "Neighbor";
  const borrowerName = borrower?.displayName ?? "Neighbor";
  return {
    toolName: loan.toolName,
    detail: `${loan.toolName}. ${ownerName} to ${borrowerName}`,
    loan,
  };
}

async function errorForOutbox(
  ctx: QueryCtx,
  eventId: string,
): Promise<Doc<"automationErrors"> | null> {
  return await ctx.db
    .query("automationErrors")
    .withIndex("by_key", (q) => q.eq("errorKey", `outbox:${eventId}`))
    .unique();
}

function emailLogRow(
  row: Doc<"notificationOutbox">,
  summary: { toolName: string; detail: string; loan: Doc<"loans"> | null },
  error: Doc<"automationErrors"> | null,
  now: number,
): AutomationLogDTO {
  const activity = notificationActivity(row, "admin", now);
  const stale = summary.loan
    ? !notificationStillApplies(summary.loan.status, row.eventType)
    : true;
  const failed = row.status === "failed";
  return {
    id: row._id,
    kind: "email",
    title: activity.label,
    detail: summary.detail,
    nextStep:
      failed && stale
        ? "No longer needed. Mark it handled."
        : (activity.hint ?? "Nothing to do."),
    at: activity.at,
    tone: activity.tone,
    retryable: failed && !stale,
    stale: failed && stale,
    outboxId: row._id,
    loanId: row.loanId,
    toolName: summary.toolName,
    ...(activity.state ? { state: activity.state } : {}),
    ...(error ? { errorId: error._id } : {}),
    ...(error?.resolvedAt !== undefined ? { resolvedAt: error.resolvedAt } : {}),
    ...(row.lastError ? { technicalDetail: row.lastError } : {}),
  };
}

async function reminderLogRow(
  ctx: QueryCtx,
  row: Doc<"reminders">,
): Promise<AutomationLogDTO> {
  const activity = reminderActivity(row);
  const summary = await loanSummary(ctx, row.loanId);
  const error = await ctx.db
    .query("automationErrors")
    .withIndex("by_key", (q) => q.eq("errorKey", `reminder:${row.reminderKey}`))
    .unique();
  const executionUrl = safeExecutionUrl(error?.executionUrl);
  return {
    id: row._id,
    kind: "reminder",
    title: activity.label,
    detail: summary.detail,
    nextStep: activity.hint ?? "Nothing to do.",
    at: activity.at,
    tone: activity.tone,
    retryable: false,
    stale: false,
    loanId: row.loanId,
    toolName: summary.toolName,
    ...(activity.state ? { state: activity.state } : {}),
    ...(error ? { errorId: error._id } : {}),
    ...(error?.resolvedAt !== undefined ? { resolvedAt: error.resolvedAt } : {}),
    ...(executionUrl ? { executionUrl } : {}),
    ...(row.lastError ? { technicalDetail: row.lastError } : {}),
  };
}

export const automationLog = adminQuery({
  args: {
    kind: automationLogKindValidator,
    paginationOpts: paginationOptsValidator,
  },
  returns: paginationResultValidator(automationLogDtoValidator),
  handler: async (ctx, args) => {
    const paginationOpts = clampPageSize(args.paginationOpts);
    const now = Date.now();

    switch (args.kind) {
      case "errors": {
        const pageResult = await ctx.db
          .query("automationErrors")
          .withIndex("by_created")
          .order("desc")
          .paginate(paginationOpts);
        const page: AutomationLogDTO[] = pageResult.page.map((row) => {
          const executionUrl = safeExecutionUrl(row.executionUrl);
          const resolved = row.resolvedAt !== undefined;
          return {
            id: row._id,
            kind: "error",
            title: row.nodeName
              ? `${row.workflowName} failed at ${row.nodeName}`
              : `${row.workflowName} failed`,
            detail: resolved ? "Handled." : "A workflow run failed.",
            nextStep: resolved
              ? "Nothing to do."
              : "Open the run in n8n, or mark it handled once you've fixed it.",
            at: row.createdAt,
            tone: resolved ? "neutral" : "danger",
            retryable: false,
            stale: false,
            errorId: row._id,
            technicalDetail: row.message,
            ...(executionUrl ? { executionUrl } : {}),
            ...(resolved ? { resolvedAt: row.resolvedAt } : {}),
          };
        });
        return { ...pageResult, page };
      }
      case "outbox_failed": {
        const pageResult = await ctx.db
          .query("notificationOutbox")
          .withIndex("by_status_next", (q) => q.eq("status", "failed"))
          .order("desc")
          .paginate(paginationOpts);
        const page: AutomationLogDTO[] = [];
        for (const row of pageResult.page) {
          page.push(
            emailLogRow(
              row,
              await loanSummary(ctx, row.loanId),
              await errorForOutbox(ctx, row.eventId),
              now,
            ),
          );
        }
        return { ...pageResult, page };
      }
      case "reminders": {
        const pageResult = await ctx.db
          .query("reminders")
          .withIndex("by_status", (q) => q.eq("status", "unknown"))
          .order("desc")
          .paginate(paginationOpts);
        const page: AutomationLogDTO[] = [];
        for (const row of pageResult.page) {
          page.push(await reminderLogRow(ctx, row));
        }
        return { ...pageResult, page };
      }
      case "recent_emails": {
        const pageResult = await ctx.db
          .query("notificationOutbox")
          .order("desc")
          .paginate(paginationOpts);
        const page: AutomationLogDTO[] = [];
        for (const row of pageResult.page) {
          page.push(
            emailLogRow(
              row,
              await loanSummary(ctx, row.loanId),
              await errorForOutbox(ctx, row.eventId),
              now,
            ),
          );
        }
        return { ...pageResult, page };
      }
      case "recent_reminders": {
        const pageResult = await ctx.db
          .query("reminders")
          .order("desc")
          .paginate(paginationOpts);
        const page: AutomationLogDTO[] = [];
        for (const row of pageResult.page) {
          page.push(await reminderLogRow(ctx, row));
        }
        return { ...pageResult, page };
      }
      default: {
        const exhaustive: never = args.kind;
        return exhaustive;
      }
    }
  },
});

export const resolveAutomationError = adminMutation({
  args: {
    errorId: v.id("automationErrors"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await ctx.db.get("automationErrors", args.errorId);
    if (!row) {
      throw appError("NOT_FOUND");
    }
    if (row.resolvedAt !== undefined) {
      return null;
    }
    const now = Date.now();
    await ctx.db.patch("automationErrors", row._id, { resolvedAt: now });
    await ctx.db.insert("auditLog", {
      actor: "user",
      actorId: ctx.user._id,
      action: "automation.error_resolved",
      targetType: "automation_error",
      targetId: row._id,
      createdAt: now,
    });
    return null;
  },
});

export const retryNotification = adminMutation({
  args: {
    outboxId: v.id("notificationOutbox"),
  },
  returns: v.object({
    retried: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const result = await requeueFailedOutbox(ctx, args.outboxId);
    if (!result.retried) {
      return { retried: false };
    }
    await ctx.db.insert("auditLog", {
      actor: "user",
      actorId: ctx.user._id,
      action: "notification.retried",
      targetType: "notification",
      targetId: args.outboxId,
      createdAt: Date.now(),
    });
    return { retried: true };
  },
});
