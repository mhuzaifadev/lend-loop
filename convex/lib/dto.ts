import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import {
  categoryValidator,
  conditionValidator,
  type Category,
  type Condition,
  type Role,
  toolStatusValidator,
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
