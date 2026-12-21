import type { Doc, Id } from "../_generated/dataModel";
import type { Category, Condition, Role } from "./validators";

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

export type ActivityItemDTO = {
  at: number;
  kind:
    | "requested"
    | "approved"
    | "declined"
    | "cancelled"
    | "returned"
    | "notification"
    | "reminder";
  label: string;
  tone: "neutral" | "success" | "warning" | "danger";
};

export type LoanDTO = {
  id: Id<"loans">;
  toolName: string;
  startDate: string;
  endDate: string;
  status: Doc<"loans">["status"];
  displayState: string;
  note?: string;
  handoffNote?: string;
  declineReason?: string;
  owner: { displayName: string };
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

export function toPublicToolDto(tool: Doc<"tools">): PublicToolDTO {
  return {
    id: tool._id,
    name: tool.name,
    category: tool.category,
  };
}
