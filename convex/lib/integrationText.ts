import {
  AUTOMATION_MESSAGE_MAX,
  OUTBOX_LAST_ERROR_MAX,
} from "./validators";

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export function sanitizeIntegrationText(
  value: string | undefined,
  max: number,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  const cleaned = value.replace(EMAIL_PATTERN, "[redacted]").trim();
  if (!cleaned) {
    return undefined;
  }
  return cleaned.slice(0, max);
}

export function sanitizeReminderError(value: string | undefined): string | undefined {
  return sanitizeIntegrationText(value, OUTBOX_LAST_ERROR_MAX);
}

export function sanitizeAutomationMessage(value: string): string {
  return sanitizeIntegrationText(value, AUTOMATION_MESSAGE_MAX) ?? "Workflow error";
}

export function firstNameOf(displayName: string): string {
  return displayName.trim().split(/\s+/)[0] ?? displayName;
}
