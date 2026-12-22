import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  auditActionValidator,
  auditActorValidator,
  auditTargetTypeValidator,
  availabilityValidator,
  cancelledByValidator,
  categoryValidator,
  conditionValidator,
  loanStatusValidator,
  outboxEventTypeValidator,
  outboxStatusValidator,
  recipientRoleValidator,
  reminderStatusValidator,
  roleValidator,
  toolStatusValidator,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkUserId: v.string(),
    displayName: v.string(),
    email: v.string(),
    role: roleValidator,
    isTrustedLender: v.boolean(),
    trustedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"])
    .index("by_trusted", ["isTrustedLender"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    status: toolStatusValidator,
    availability: availabilityValidator,
    currentLoanId: v.optional(v.id("loans")),
    removedReason: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_status_category", ["status", "category"])
    .index("by_status_availability", ["status", "availability"])
    .index("by_owner", ["ownerId"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["status"],
    }),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    toolName: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
    status: loanStatusValidator,
    handoffNote: v.optional(v.string()),
    declineReason: v.optional(v.string()),
    cancelledBy: v.optional(cancelledByValidator),
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_borrower_status", ["borrowerId", "status"])
    .index("by_owner_status", ["ownerId", "status"])
    .index("by_status_endDate", ["status", "endDate"]),

  notificationOutbox: defineTable({
    eventId: v.string(),
    loanId: v.id("loans"),
    eventType: outboxEventTypeValidator,
    recipientRole: recipientRoleValidator,
    status: outboxStatusValidator,
    attempts: v.number(),
    nextAttemptAt: v.optional(v.number()),
    lastError: v.optional(v.string()),
    channel: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_eventId", ["eventId"])
    .index("by_loan", ["loanId"])
    .index("by_status_next", ["status", "nextAttemptAt"]),

  reminders: defineTable({
    reminderKey: v.string(),
    loanId: v.id("loans"),
    asOfDate: v.string(),
    status: reminderStatusValidator,
    runId: v.string(),
    attempts: v.number(),
    lastError: v.optional(v.string()),
    sentAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_key", ["reminderKey"])
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"]),

  automationErrors: defineTable({
    errorKey: v.string(),
    workflowName: v.string(),
    executionId: v.string(),
    nodeName: v.optional(v.string()),
    message: v.string(),
    executionUrl: v.optional(v.string()),
    resolvedAt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_key", ["errorKey"])
    .index("by_created", ["createdAt"])
    .index("by_resolved", ["resolvedAt"]),

  webhookNonces: defineTable({
    requestId: v.string(),
    receivedAt: v.number(),
  })
    .index("by_requestId", ["requestId"])
    .index("by_receivedAt", ["receivedAt"]),

  auditLog: defineTable({
    actorId: v.optional(v.id("users")),
    actor: auditActorValidator,
    action: auditActionValidator,
    targetType: auditTargetTypeValidator,
    targetId: v.string(),
    reason: v.optional(v.string()),
    createdAt: v.number(),
  }),
});
