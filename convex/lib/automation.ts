import type { Doc } from "../_generated/dataModel";
import type { LoanStatus } from "./validators";

export const ACCEPTED_UNCONFIRMED_MS = 30 * 60 * 1000;

export type ActivityKind =
  | "requested"
  | "approved"
  | "declined"
  | "cancelled"
  | "returned"
  | "notification"
  | "reminder";

export type ActivityTone = "neutral" | "success" | "warning" | "danger";

export type AutomationState =
  | "queued"
  | "retrying"
  | "sent"
  | "failed"
  | "unconfirmed";

export type ViewerRole = "owner" | "borrower" | "admin";

export type OutboxEventType = Doc<"notificationOutbox">["eventType"];

export type ActivityItem = {
  at: number;
  kind: ActivityKind;
  label: string;
  tone: ActivityTone;
  state?: AutomationState;
  hint?: string;
};

export function notificationStillApplies(
  status: LoanStatus,
  eventType: OutboxEventType,
): boolean {
  switch (eventType) {
    case "loan.requested":
      return status === "requested";
    case "loan.approved":
      return status === "approved";
    case "loan.declined":
      return status === "declined";
    case "loan.cancelled":
      return status === "cancelled";
    case "loan.returned":
      return status === "returned";
    default: {
      const exhaustive: never = eventType;
      return exhaustive;
    }
  }
}

function emailName(eventType: OutboxEventType): string {
  switch (eventType) {
    case "loan.requested":
      return "Request email";
    case "loan.approved":
      return "Approval email";
    case "loan.declined":
      return "Decline email";
    case "loan.cancelled":
      return "Cancellation email";
    case "loan.returned":
      return "Return email";
    default: {
      const exhaustive: never = eventType;
      return exhaustive;
    }
  }
}

function withState(
  at: number,
  kind: "notification" | "reminder",
  label: string,
  tone: ActivityTone,
  state: AutomationState,
  hint?: string,
): ActivityItem {
  return {
    at,
    kind,
    label,
    tone,
    state,
    ...(hint ? { hint } : {}),
  };
}

function failedEmailHint(
  eventType: OutboxEventType,
  viewerRole: ViewerRole,
): string {
  switch (eventType) {
    case "loan.requested":
      return viewerRole === "owner"
        ? "You can still answer the request here."
        : "The owner can still see the request here.";
    case "loan.approved":
      return "Open the loan for pickup details.";
    case "loan.declined":
      return "The decision is already saved on this loan.";
    case "loan.cancelled":
      return "The loan is already cancelled.";
    case "loan.returned":
      return "The return is already saved on this loan.";
    default: {
      const exhaustive: never = eventType;
      return exhaustive;
    }
  }
}

export function notificationActivity(
  row: Doc<"notificationOutbox">,
  viewerRole: ViewerRole,
  nowMs: number,
): ActivityItem {
  const name = emailName(row.eventType);
  const at = row.updatedAt;

  switch (row.status) {
    case "pending":
      if (row.attempts > 0) {
        return withState(
          at,
          "notification",
          `${name} retrying`,
          "warning",
          "retrying",
          "LendLoop will try again. You don't need to do anything.",
        );
      }
      return withState(
        at,
        "notification",
        `${name} queued`,
        "neutral",
        "queued",
        "This sends on its own. Check back in a minute.",
      );
    case "sending":
      if (row.attempts > 1) {
        return withState(
          at,
          "notification",
          `${name} retrying`,
          "warning",
          "retrying",
          "LendLoop will try again. You don't need to do anything.",
        );
      }
      return withState(
        at,
        "notification",
        `${name} sending`,
        "neutral",
        "queued",
        "This sends on its own. Check back in a minute.",
      );
    case "accepted":
      if (nowMs - row.updatedAt >= ACCEPTED_UNCONFIRMED_MS) {
        return withState(
          at,
          "notification",
          `${name} not confirmed`,
          "warning",
          "unconfirmed",
          "The email may have been sent. Check with the other person if you're unsure.",
        );
      }
      return withState(
        at,
        "notification",
        `${name} sending`,
        "neutral",
        "queued",
        "This sends on its own. Check back in a minute.",
      );
    case "notified":
      return withState(at, "notification", `${name} sent`, "success", "sent");
    case "failed":
      return withState(
        at,
        "notification",
        `${name} failed`,
        "danger",
        "failed",
        failedEmailHint(row.eventType, viewerRole),
      );
    default: {
      const exhaustive: never = row.status;
      return exhaustive;
    }
  }
}

export function reminderActivity(row: Doc<"reminders">): ActivityItem {
  switch (row.status) {
    case "sending":
      if (row.attempts > 0) {
        return withState(
          row.updatedAt,
          "reminder",
          "Reminder retrying",
          "warning",
          "retrying",
          "LendLoop will try again. You don't need to do anything.",
        );
      }
      return withState(
        row.updatedAt,
        "reminder",
        "Reminder sending",
        "warning",
        "queued",
        "This sends on its own. Check back in a minute.",
      );
    case "sent":
      return withState(
        row.sentAt ?? row.updatedAt,
        "reminder",
        "Reminder sent",
        "success",
        "sent",
      );
    case "failed":
      return withState(
        row.updatedAt,
        "reminder",
        "Reminder failed",
        "danger",
        "failed",
        "The next reminder goes out tomorrow.",
      );
    case "unknown":
      return withState(
        row.updatedAt,
        "reminder",
        "Reminder not confirmed",
        "warning",
        "unconfirmed",
        "It may have been sent. The next reminder goes out tomorrow.",
      );
    default: {
      const exhaustive: never = row.status;
      return exhaustive;
    }
  }
}

function canSeeNotification(
  row: Doc<"notificationOutbox">,
  viewerRole: ViewerRole,
): boolean {
  if (viewerRole === "admin") {
    return true;
  }
  return row.recipientRole === viewerRole;
}

function loanEvents(loan: Doc<"loans">): ActivityItem[] {
  const items: ActivityItem[] = [
    {
      at: loan.createdAt,
      kind: "requested",
      label: "Request sent",
      tone: "neutral",
    },
  ];
  if (
    (loan.status === "approved" || loan.status === "returned") &&
    loan.decidedAt
  ) {
    items.push({
      at: loan.decidedAt,
      kind: "approved",
      label: "Approved",
      tone: "success",
    });
  }
  if (loan.status === "declined" && loan.decidedAt) {
    items.push({
      at: loan.decidedAt,
      kind: "declined",
      label: "Declined",
      tone: "danger",
    });
  }
  if (loan.status === "cancelled" && loan.cancelledAt) {
    items.push({
      at: loan.cancelledAt,
      kind: "cancelled",
      label: "Cancelled",
      tone: "warning",
    });
  }
  if (loan.status === "returned" && loan.returnedAt) {
    items.push({
      at: loan.returnedAt,
      kind: "returned",
      label: "Returned",
      tone: "success",
    });
  }
  return items;
}

export function buildLoanActivity(args: {
  loan: Doc<"loans">;
  outbox: Doc<"notificationOutbox">[];
  reminders: Doc<"reminders">[];
  viewerRole: ViewerRole;
  nowMs: number;
}): ActivityItem[] {
  const notifications = args.outbox
    .filter((row) => canSeeNotification(row, args.viewerRole))
    .map((row) => notificationActivity(row, args.viewerRole, args.nowMs));
  const reminders = args.reminders.map((row) => reminderActivity(row));
  return [...loanEvents(args.loan), ...notifications, ...reminders].sort(
    (a, b) => a.at - b.at,
  );
}
