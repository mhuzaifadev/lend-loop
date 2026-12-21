import { ConvexError } from "convex/values";

const DEFAULT_FALLBACK = "Something went wrong. Try again.";

const CODE_COPY: Record<string, string> = {
  UNAUTHENTICATED: "Sign in to continue.",
  FORBIDDEN: "You can't do that on this loan.",
  NOT_FOUND: "That listing or loan isn't available. It may have been removed, or it isn't yours.",
  INVALID: "Check the dates and details, then try again.",
  CONFLICT: "Those dates were just taken. Pick new dates or ask the owner.",
};

export function convexErrorMessage(
  error: unknown,
  fallback = DEFAULT_FALLBACK,
): string {
  if (fallback !== DEFAULT_FALLBACK) {
    return fallback;
  }
  if (error instanceof ConvexError) {
    const data = error.data as { code?: string };
    if (data.code && CODE_COPY[data.code]) {
      return CODE_COPY[data.code]!;
    }
  }
  return fallback;
}
