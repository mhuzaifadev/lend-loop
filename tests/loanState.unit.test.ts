import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import {
  assertTransition,
  nextStatus,
  type LoanTransitionAction,
} from "../convex/lib/loanState";
import type { LoanStatus } from "../convex/lib/validators";

const statuses: LoanStatus[] = [
  "requested",
  "approved",
  "declined",
  "cancelled",
  "returned",
];
const actions: LoanTransitionAction[] = [
  "approve",
  "decline",
  "cancel",
  "markReturned",
];

const legal: Array<[LoanStatus, LoanTransitionAction, LoanStatus]> = [
  ["requested", "approve", "approved"],
  ["requested", "decline", "declined"],
  ["requested", "cancel", "cancelled"],
  ["approved", "markReturned", "returned"],
  ["approved", "cancel", "cancelled"],
];

function errorCode(error: unknown): string | undefined {
  if (error instanceof ConvexError) {
    const data = error.data as { code?: string };
    return data.code;
  }
  return undefined;
}

describe("loan state machine", () => {
  it.each(legal)("%s + %s -> %s", (status, action, expected) => {
    expect(nextStatus(status, action)).toBe(expected);
    expect(assertTransition(status, action)).toBe(expected);
  });

  it("rejects every illegal transition with CONFLICT", () => {
    const legalKeys = new Set(legal.map(([status, action]) => `${status}:${action}`));
    for (const status of statuses) {
      for (const action of actions) {
        if (legalKeys.has(`${status}:${action}`)) {
          continue;
        }
        expect(nextStatus(status, action)).toBeNull();
        try {
          assertTransition(status, action);
          throw new Error(`expected CONFLICT for ${status} ${action}`);
        } catch (error) {
          expect(errorCode(error)).toBe("CONFLICT");
        }
      }
    }
  });
});
