import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import {
  compareIsoDates,
  firstNameOf,
  formatDateRange,
  formatWeekdayDate,
  inclusiveDayCount,
  rangesOverlap,
  todayIso,
} from "@/lib/dates";

export type LoanCard = FunctionReturnType<typeof api.loans.incoming>[number];

export function daysLabel(startDate: string, endDate: string): string {
  const days = inclusiveDayCount(startDate, endDate);
  return days === 1 ? "1 day" : `${days} days`;
}

export function canCancelLoan(loan: LoanCard, today = todayIso()): boolean {
  if (loan.viewerRole === "borrower") {
    return (
      loan.status === "requested" ||
      (loan.status === "approved" && compareIsoDates(today, loan.startDate) < 0)
    );
  }
  if (loan.viewerRole === "owner") {
    return (
      loan.status === "approved" && compareIsoDates(today, loan.startDate) < 0
    );
  }
  return false;
}

export function canMarkReturned(loan: LoanCard, today = todayIso()): boolean {
  return (
    loan.viewerRole === "owner" &&
    loan.status === "approved" &&
    compareIsoDates(loan.startDate, today) <= 0
  );
}

export function overlappingPending(
  loan: LoanCard,
  pending: LoanCard[],
): LoanCard[] {
  return pending.filter(
    (other) =>
      other.id !== loan.id &&
      other.toolId === loan.toolId &&
      rangesOverlap(loan.startDate, loan.endDate, other.startDate, other.endDate),
  );
}

export function overlapWarning(loan: LoanCard, pending: LoanCard[]): string | undefined {
  const clashes = overlappingPending(loan, pending);
  if (clashes.length === 0) {
    return undefined;
  }
  const first = clashes[0]!;
  const name = firstNameOf(first.borrower.displayName);
  return `Overlaps with ${name}'s request for ${formatDateRange(first.startDate, first.endDate)}. Approving this one cancels ${name}'s automatically.`;
}

export function borrowingLine(loan: LoanCard, today = todayIso()): string {
  switch (loan.status) {
    case "requested":
      return `Waiting for ${firstNameOf(loan.owner.displayName)} to reply`;
    case "approved":
      if (compareIsoDates(loan.startDate, today) > 0) {
        return loan.handoffNote
          ? `Pick up ${formatWeekdayDate(loan.startDate)}: ${loan.handoffNote}`
          : `Pick up ${formatWeekdayDate(loan.startDate)}`;
      }
      return `Return to ${firstNameOf(loan.owner.displayName)} by ${formatWeekdayDate(loan.endDate)}`;
    case "declined":
      return loan.declineReason
        ? `${firstNameOf(loan.owner.displayName)}: "${loan.declineReason}"`
        : `${firstNameOf(loan.owner.displayName)} declined`;
    case "cancelled":
      return loan.cancelledBy === "system"
        ? "Those dates were taken"
        : "Cancelled";
    case "returned":
      return `Returned to ${firstNameOf(loan.owner.displayName)}`;
    default: {
      const exhaustive: never = loan.status;
      return exhaustive;
    }
  }
}

export function latestAutomation(loan: LoanCard): LoanCard["activity"][number] | undefined {
  for (let index = loan.activity.length - 1; index >= 0; index -= 1) {
    const item = loan.activity[index];
    if (item && (item.kind === "notification" || item.kind === "reminder")) {
      return item;
    }
  }
  return undefined;
}
