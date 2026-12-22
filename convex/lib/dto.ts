import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import {
  buildLoanActivity,
  type ActivityItem,
  type AutomationState,
} from "./automation";
import { compareIsoDates, daysBetween } from "./dates";
import {
  auditActionValidator,
  auditTargetTypeValidator,
  availabilityValidator,
  cancelledByValidator,
  categoryValidator,
  conditionValidator,
  type AuditAction,
  type AuditTargetType,
  type Availability,
  type CancelledBy,
  type Category,
  type Condition,
  loanStatusValidator,
  type LoanStatus,
  type Role,
  toolStatusValidator,
  type ToolStatus,
} from "./validators";

export type PublicToolDTO = {
  id: Id<"tools">;
  name: string;
  category: Category;
};

export type ToolCardDTO = {
  id: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  owner: { displayName: string; isTrustedLender: boolean; isMe: boolean };
  availability: { state: "available" | "on_loan" | "overdue"; backOn?: string };
  myOpenRequest?: { loanId: Id<"loans">; status: "requested" | "approved" };
};

export type ActivityItemDTO = ActivityItem;

const automationStateValidator = v.union(
  v.literal("queued"),
  v.literal("retrying"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("unconfirmed"),
);

export const automationLogKindValidator = v.union(
  v.literal("errors"),
  v.literal("outbox_failed"),
  v.literal("reminders"),
  v.literal("recent_emails"),
  v.literal("recent_reminders"),
);

export type AutomationLogKind =
  | "errors"
  | "outbox_failed"
  | "reminders"
  | "recent_emails"
  | "recent_reminders";

export type LoanDTO = {
  id: Id<"loans">;
  toolId: Id<"tools">;
  toolName: string;
  category: Category;
  startDate: string;
  endDate: string;
  status: Doc<"loans">["status"];
  displayState: string;
  note?: string;
  handoffNote?: string;
  declineReason?: string;
  cancelledBy?: CancelledBy;
  createdAt: number;
  owner: { displayName: string; isTrustedLender: boolean };
  borrower: { displayName: string };
  viewerRole: "owner" | "borrower" | "admin";
  activity: ActivityItemDTO[];
};

export type MeDTO = {
  displayName: string;
  role: Role;
  isTrustedLender: boolean;
};

export type EnsureMeDTO = {
  id: Id<"users">;
  role: Role;
};

export function toMeDto(user: Doc<"users">): MeDTO {
  return {
    displayName: user.displayName,
    role: user.role,
    isTrustedLender: user.isTrustedLender,
  };
}

export function toEnsureMeDto(user: Doc<"users">): EnsureMeDTO {
  return {
    id: user._id,
    role: user.role,
  };
}

export type MineToolDTO = ToolCardDTO & {
  pendingCount: number;
  status: Doc<"tools">["status"];
  removedReason?: string;
};

export type ToolDetailDTO = ToolCardDTO & {
  upcoming: { start: string; end: string }[];
};

export const publicToolDtoValidator = v.object({
  id: v.id("tools"),
  name: v.string(),
  category: categoryValidator,
});

const toolCardFields = {
  id: v.id("tools"),
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
  owner: v.object({
    displayName: v.string(),
    isTrustedLender: v.boolean(),
    isMe: v.boolean(),
  }),
  availability: v.object({
    state: v.union(
      v.literal("available"),
      v.literal("on_loan"),
      v.literal("overdue"),
    ),
    backOn: v.optional(v.string()),
  }),
  myOpenRequest: v.optional(
    v.object({
      loanId: v.id("loans"),
      status: v.union(v.literal("requested"), v.literal("approved")),
    }),
  ),
};

export const toolCardDtoValidator = v.object(toolCardFields);

export const mineToolDtoValidator = v.object({
  ...toolCardFields,
  pendingCount: v.number(),
  status: toolStatusValidator,
  removedReason: v.optional(v.string()),
});

export const toolDetailDtoValidator = v.object({
  ...toolCardFields,
  upcoming: v.array(
    v.object({
      start: v.string(),
      end: v.string(),
    }),
  ),
});

const activityItemDtoValidator = v.object({
  at: v.number(),
  kind: v.union(
    v.literal("requested"),
    v.literal("approved"),
    v.literal("declined"),
    v.literal("cancelled"),
    v.literal("returned"),
    v.literal("notification"),
    v.literal("reminder"),
  ),
  label: v.string(),
  tone: v.union(
    v.literal("neutral"),
    v.literal("success"),
    v.literal("warning"),
    v.literal("danger"),
  ),
  state: v.optional(automationStateValidator),
  hint: v.optional(v.string()),
});

export const loanDtoValidator = v.object({
  id: v.id("loans"),
  toolId: v.id("tools"),
  toolName: v.string(),
  category: categoryValidator,
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatusValidator,
  displayState: v.string(),
  note: v.optional(v.string()),
  handoffNote: v.optional(v.string()),
  declineReason: v.optional(v.string()),
  cancelledBy: v.optional(cancelledByValidator),
  createdAt: v.number(),
  owner: v.object({
    displayName: v.string(),
    isTrustedLender: v.boolean(),
  }),
  borrower: v.object({ displayName: v.string() }),
  viewerRole: v.union(
    v.literal("owner"),
    v.literal("borrower"),
    v.literal("admin"),
  ),
  activity: v.array(activityItemDtoValidator),
});

export const loanCountsDtoValidator = v.object({
  incomingPending: v.number(),
  lentOut: v.number(),
  lentOverdue: v.number(),
  borrowingActive: v.number(),
  nextPickup: v.optional(v.string()),
  listingsActive: v.number(),
  listingsAvailable: v.number(),
});

export const attentionDtoValidator = v.object({
  incoming: v.array(
    v.object({
      loan: loanDtoValidator,
      overlapsApproved: v.boolean(),
    }),
  ),
  overdue: v.array(
    v.object({
      loan: loanDtoValidator,
      lastReminderAt: v.optional(v.number()),
    }),
  ),
  nextPickup: v.optional(loanDtoValidator),
});

export const agendaItemDtoValidator = v.object({
  kind: v.union(v.literal("pickup"), v.literal("return")),
  date: v.string(),
  loan: loanDtoValidator,
});

export type AdminToolDTO = {
  id: Id<"tools">;
  name: string;
  category: Category;
  status: ToolStatus;
  availability: Availability;
  owner: { displayName: string; isTrustedLender: boolean };
  removedReason?: string;
};

export type AdminLoanDTO = {
  id: Id<"loans">;
  toolName: string;
  ownerName: string;
  borrowerName: string;
  startDate: string;
  endDate: string;
  status: LoanStatus;
  displayState: string;
  lastReminderAt?: number;
};

export type AdminLenderDTO = {
  userId: Id<"users">;
  displayName: string;
  activeListings: number;
  completedLoans: number;
  isTrustedLender: boolean;
};

export type AdminAuditDTO = {
  id: Id<"auditLog">;
  action: AuditAction;
  actorName: string;
  targetType: AuditTargetType;
  targetLabel: string;
  reason?: string;
  createdAt: number;
};

export type AdminCountsDTO = {
  activeLoans: number;
  overdue: number;
  listings: number;
  listingsRemoved: number;
  requestsWaiting: number;
  openIssues: number;
};

export type AutomationLogDTO = {
  id: string;
  kind: "error" | "email" | "reminder";
  title: string;
  detail: string;
  nextStep: string;
  at: number;
  tone: ActivityItem["tone"];
  retryable: boolean;
  stale: boolean;
  outboxId?: Id<"notificationOutbox">;
  errorId?: Id<"automationErrors">;
  loanId?: Id<"loans">;
  executionUrl?: string;
  technicalDetail?: string;
  resolvedAt?: number;
  toolName?: string;
  state?: AutomationState;
};

export const adminToolDtoValidator = v.object({
  id: v.id("tools"),
  name: v.string(),
  category: categoryValidator,
  status: toolStatusValidator,
  availability: availabilityValidator,
  owner: v.object({
    displayName: v.string(),
    isTrustedLender: v.boolean(),
  }),
  removedReason: v.optional(v.string()),
});

export const adminLoanDtoValidator = v.object({
  id: v.id("loans"),
  toolName: v.string(),
  ownerName: v.string(),
  borrowerName: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  status: loanStatusValidator,
  displayState: v.string(),
  lastReminderAt: v.optional(v.number()),
});

export const adminLenderDtoValidator = v.object({
  userId: v.id("users"),
  displayName: v.string(),
  activeListings: v.number(),
  completedLoans: v.number(),
  isTrustedLender: v.boolean(),
});

export const adminAuditDtoValidator = v.object({
  id: v.id("auditLog"),
  action: auditActionValidator,
  actorName: v.string(),
  targetType: auditTargetTypeValidator,
  targetLabel: v.string(),
  reason: v.optional(v.string()),
  createdAt: v.number(),
});

export const adminCountsDtoValidator = v.object({
  activeLoans: v.number(),
  overdue: v.number(),
  listings: v.number(),
  listingsRemoved: v.number(),
  requestsWaiting: v.number(),
  openIssues: v.number(),
});

export const automationLogDtoValidator = v.object({
  id: v.string(),
  kind: v.union(v.literal("error"), v.literal("email"), v.literal("reminder")),
  title: v.string(),
  detail: v.string(),
  nextStep: v.string(),
  at: v.number(),
  tone: v.union(
    v.literal("neutral"),
    v.literal("success"),
    v.literal("warning"),
    v.literal("danger"),
  ),
  retryable: v.boolean(),
  stale: v.boolean(),
  outboxId: v.optional(v.id("notificationOutbox")),
  errorId: v.optional(v.id("automationErrors")),
  loanId: v.optional(v.id("loans")),
  executionUrl: v.optional(v.string()),
  technicalDetail: v.optional(v.string()),
  resolvedAt: v.optional(v.number()),
  toolName: v.optional(v.string()),
  state: v.optional(automationStateValidator),
});

export function toAdminToolDto(
  tool: Doc<"tools">,
  owner: Doc<"users">,
): AdminToolDTO {
  return {
    id: tool._id,
    name: tool.name,
    category: tool.category,
    status: tool.status,
    availability: tool.availability,
    owner: {
      displayName: owner.displayName,
      isTrustedLender: owner.isTrustedLender,
    },
    ...(tool.removedReason ? { removedReason: tool.removedReason } : {}),
  };
}

export function toPublicToolDto(tool: Doc<"tools">): PublicToolDTO {
  return {
    id: tool._id,
    name: tool.name,
    category: tool.category,
  };
}

export function toToolCardDto(args: {
  tool: Doc<"tools">;
  owner: Doc<"users">;
  viewerId: Id<"users">;
  backOn?: string;
  myOpenRequest?: ToolCardDTO["myOpenRequest"];
}): ToolCardDTO {
  const availability: ToolCardDTO["availability"] =
    args.tool.availability === "on_loan"
      ? args.backOn
        ? { state: "on_loan", backOn: args.backOn }
        : { state: "on_loan" }
      : { state: "available" };

  return {
    id: args.tool._id,
    name: args.tool.name,
    category: args.tool.category,
    condition: args.tool.condition,
    description: args.tool.description,
    owner: {
      displayName: args.owner.displayName,
      isTrustedLender: args.owner.isTrustedLender,
      isMe: args.owner._id === args.viewerId,
    },
    availability,
    ...(args.myOpenRequest ? { myOpenRequest: args.myOpenRequest } : {}),
  };
}

export function loanDisplayState(
  loan: Pick<Doc<"loans">, "status" | "startDate" | "endDate">,
  todayIso: string,
): string {
  switch (loan.status) {
    case "requested":
      return "Waiting for reply";
    case "approved": {
      if (compareIsoDates(loan.startDate, todayIso) > 0) {
        return "Upcoming";
      }
      if (compareIsoDates(loan.endDate, todayIso) < 0) {
        const days = daysBetween(loan.endDate, todayIso);
        return days === 1 ? "Overdue 1 day" : `Overdue ${days} days`;
      }
      return "On loan";
    }
    case "declined":
      return "Declined";
    case "cancelled":
      return "Cancelled";
    case "returned":
      return "Returned";
    default: {
      const exhaustive: never = loan.status;
      return exhaustive;
    }
  }
}

export function toLoanDto(args: {
  loan: Doc<"loans">;
  owner: Doc<"users">;
  borrower: Doc<"users">;
  category: Category;
  viewerRole: LoanDTO["viewerRole"];
  todayIso: string;
  outbox: Doc<"notificationOutbox">[];
  reminders: Doc<"reminders">[];
  nowMs?: number;
}): LoanDTO {
  const showHandoff =
    Boolean(args.loan.handoffNote) &&
    (args.loan.status === "approved" || args.loan.status === "returned");

  const activity = buildLoanActivity({
    loan: args.loan,
    outbox: args.outbox,
    reminders: args.reminders,
    viewerRole: args.viewerRole,
    nowMs: args.nowMs ?? Date.now(),
  });

  return {
    id: args.loan._id,
    toolId: args.loan.toolId,
    toolName: args.loan.toolName,
    category: args.category,
    startDate: args.loan.startDate,
    endDate: args.loan.endDate,
    status: args.loan.status,
    displayState: loanDisplayState(args.loan, args.todayIso),
    createdAt: args.loan.createdAt,
    ...(args.loan.note ? { note: args.loan.note } : {}),
    ...(showHandoff && args.loan.handoffNote
      ? { handoffNote: args.loan.handoffNote }
      : {}),
    ...(args.loan.declineReason ? { declineReason: args.loan.declineReason } : {}),
    ...(args.loan.cancelledBy ? { cancelledBy: args.loan.cancelledBy } : {}),
    owner: {
      displayName: args.owner.displayName,
      isTrustedLender: args.owner.isTrustedLender,
    },
    borrower: { displayName: args.borrower.displayName },
    viewerRole: args.viewerRole,
    activity,
  };
}
