import type { Doc } from "../_generated/dataModel";
import { appError } from "./auth";

export type LoanAction =
  | "approve"
  | "decline"
  | "markReturned"
  | "cancel"
  | "view";

export type LoanRole = "owner" | "borrower" | "admin";

const ALLOWED_ROLES: Record<LoanAction, readonly LoanRole[]> = {
  approve: ["owner"],
  decline: ["owner"],
  markReturned: ["owner"],
  cancel: ["owner", "borrower"],
  view: ["owner", "borrower", "admin"],
};

export function isToolOwner(
  user: Pick<Doc<"users">, "_id">,
  tool: Pick<Doc<"tools">, "ownerId">,
): boolean {
  return tool.ownerId === user._id;
}

export function loanRoleOf(
  user: Pick<Doc<"users">, "_id" | "role">,
  loan: Pick<Doc<"loans">, "ownerId" | "borrowerId">,
): LoanRole | null {
  if (loan.ownerId === user._id) {
    return "owner";
  }
  if (loan.borrowerId === user._id) {
    return "borrower";
  }
  if (user.role === "admin") {
    return "admin";
  }
  return null;
}

export function assertCan(
  action: LoanAction,
  user: Pick<Doc<"users">, "_id" | "role">,
  loan: Pick<Doc<"loans">, "ownerId" | "borrowerId">,
): LoanRole {
  const role = loanRoleOf(user, loan);
  const allowed = ALLOWED_ROLES[action];
  if (!role || !allowed.includes(role)) {
    throw appError("FORBIDDEN");
  }
  return role;
}
