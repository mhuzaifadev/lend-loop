import { v } from "convex/values";

export const roleValidator = v.union(v.literal("user"), v.literal("admin"));
export type Role = "user" | "admin";

export const categoryValidator = v.union(
  v.literal("power_tools"),
  v.literal("hand_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("cleaning"),
  v.literal("ladders"),
  v.literal("other"),
);
export type Category =
  | "power_tools"
  | "hand_tools"
  | "garden"
  | "kitchen"
  | "camping"
  | "cleaning"
  | "ladders"
  | "other";

export const conditionValidator = v.union(
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair"),
  v.literal("well_used"),
);
export type Condition = "like_new" | "good" | "fair" | "well_used";

export const toolStatusValidator = v.union(
  v.literal("active"),
  v.literal("removed"),
);
export type ToolStatus = "active" | "removed";

export const availabilityValidator = v.union(
  v.literal("available"),
  v.literal("on_loan"),
);
export type Availability = "available" | "on_loan";

export const loanStatusValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned"),
);
export type LoanStatus =
  | "requested"
  | "approved"
  | "declined"
  | "cancelled"
  | "returned";

export const cancelledByValidator = v.union(
  v.literal("borrower"),
  v.literal("owner"),
  v.literal("system"),
  v.literal("admin"),
);
export type CancelledBy = "borrower" | "owner" | "system" | "admin";

export const outboxEventTypeValidator = v.union(
  v.literal("loan.requested"),
  v.literal("loan.approved"),
  v.literal("loan.declined"),
  v.literal("loan.cancelled"),
  v.literal("loan.returned"),
);

export const recipientRoleValidator = v.union(
  v.literal("owner"),
  v.literal("borrower"),
);

export const outboxStatusValidator = v.union(
  v.literal("pending"),
  v.literal("sending"),
  v.literal("accepted"),
  v.literal("notified"),
  v.literal("failed"),
);

export const reminderStatusValidator = v.union(
  v.literal("sending"),
  v.literal("sent"),
  v.literal("failed"),
  v.literal("unknown"),
);

export const auditActorValidator = v.union(
  v.literal("user"),
  v.literal("system"),
);
export type AuditActor = "user" | "system";

export const auditActionValidator = v.union(
  v.literal("tool.removed_by_admin"),
  v.literal("user.trusted_set"),
  v.literal("user.trusted_unset"),
  v.literal("role.changed"),
  v.literal("automation.error_resolved"),
  v.literal("notification.retried"),
);
export type AuditAction =
  | "tool.removed_by_admin"
  | "user.trusted_set"
  | "user.trusted_unset"
  | "role.changed"
  | "automation.error_resolved"
  | "notification.retried";

export const auditTargetTypeValidator = v.union(
  v.literal("tool"),
  v.literal("user"),
  v.literal("automation_error"),
  v.literal("notification"),
);
export type AuditTargetType = "tool" | "user" | "automation_error" | "notification";

export const adminLoanFilterValidator = v.union(
  v.literal("requested"),
  v.literal("approved"),
  v.literal("overdue"),
  v.literal("closed"),
);
export type AdminLoanFilter = "requested" | "approved" | "overdue" | "closed";

export const TOOL_NAME_MIN = 3;
export const TOOL_NAME_MAX = 60;
export const TOOL_DESCRIPTION_MAX = 280;
export const LOAN_NOTE_MAX = 280;
export const HANDOFF_NOTE_MAX = 200;
export const DECLINE_REASON_MAX = 200;
export const ADMIN_REASON_MAX = 200;
export const ADMIN_SEARCH_MAX = 60;
export const OUTBOX_LAST_ERROR_MAX = 300;
export const AUTOMATION_MESSAGE_MAX = 500;
export const MAX_LOAN_DAYS = 14;
export const MAX_ACTIVE_LISTINGS = 50;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
