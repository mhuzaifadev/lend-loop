import { ConvexError } from "convex/values";

export function convexErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Try again.",
): string {
  if (error instanceof ConvexError) {
    const data = error.data as { message?: string; code?: string };
    if (data.message) {
      return data.message;
    }
  }
  return fallback;
}
