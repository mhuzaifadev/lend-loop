import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type AdminLoanRow = FunctionReturnType<
  typeof api.admin.listLoans
>["page"][number];
export type AdminToolRow = FunctionReturnType<
  typeof api.admin.listTools
>["page"][number];
export type AdminLenderRow = FunctionReturnType<
  typeof api.admin.listLenders
>[number];
export type AdminAuditRow = FunctionReturnType<
  typeof api.admin.listAuditLog
>["page"][number];

export const ADMIN_TABS = [
  { id: "loans", label: "All loans", short: "Loans" },
  { id: "listings", label: "Listings", short: "Listings" },
  { id: "lenders", label: "Lenders", short: "Lenders" },
  { id: "audit", label: "Audit log", short: "Audit" },
  { id: "automation", label: "Automation", short: "Auto" },
] as const;

export type AdminTabId = (typeof ADMIN_TABS)[number]["id"];

export const LOAN_FILTERS = [
  { id: "all", label: "All" },
  { id: "requested", label: "Waiting" },
  { id: "approved", label: "Approved" },
  { id: "overdue", label: "Overdue" },
  { id: "closed", label: "Closed" },
] as const;

export type LoanFilterId = (typeof LOAN_FILTERS)[number]["id"];

export function isAdminTab(value: string | null): value is AdminTabId {
  return ADMIN_TABS.some((tab) => tab.id === value);
}

export function isLoanFilter(value: string | null): value is LoanFilterId {
  return LOAN_FILTERS.some((filter) => filter.id === value);
}

export function auditActionLabel(
  action: AdminAuditRow["action"],
): string {
  switch (action) {
    case "tool.removed_by_admin":
      return "Removed listing";
    case "user.trusted_set":
      return "Marked Trusted Lender";
    case "user.trusted_unset":
      return "Removed Trusted Lender";
    case "role.changed":
      return "Changed role";
    case "automation.error_resolved":
      return "Marked an automation error handled";
    case "notification.retried":
      return "Retried an email";
    default: {
      const exhaustive: never = action;
      return exhaustive;
    }
  }
}
