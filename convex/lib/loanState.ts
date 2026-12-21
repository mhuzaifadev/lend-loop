import { appError } from "./auth";
import type { LoanStatus } from "./validators";

export type LoanTransitionAction =
  | "approve"
  | "decline"
  | "cancel"
  | "markReturned";

export const transitions = {
  requested: { approve: "approved", decline: "declined", cancel: "cancelled" },
  approved: { markReturned: "returned", cancel: "cancelled" },
  declined: {},
  cancelled: {},
  returned: {},
} as const;

export function nextStatus(
  status: LoanStatus,
  action: LoanTransitionAction,
): LoanStatus | null {
  const row = transitions[status] as Partial<
    Record<LoanTransitionAction, LoanStatus>
  >;
  return row[action] ?? null;
}

export function assertTransition(
  status: LoanStatus,
  action: LoanTransitionAction,
): LoanStatus {
  const next = nextStatus(status, action);
  if (!next) {
    throw appError("CONFLICT", "That loan can no longer change in this way.");
  }
  return next;
}
