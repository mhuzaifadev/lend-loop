import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import type { Id } from "../convex/_generated/dataModel";
import {
  assertCan,
  isToolOwner,
  loanRoleOf,
  type LoanAction,
} from "../convex/lib/permissions";

const ownerId = "users_owner" as Id<"users">;
const borrowerId = "users_borrower" as Id<"users">;
const strangerId = "users_stranger" as Id<"users">;
const adminId = "users_admin" as Id<"users">;

const owner = { _id: ownerId, role: "user" as const };
const borrower = { _id: borrowerId, role: "user" as const };
const stranger = { _id: strangerId, role: "user" as const };
const admin = { _id: adminId, role: "admin" as const };

const loan = { ownerId, borrowerId };
const tool = { ownerId };

function errorCode(error: unknown): string | undefined {
  if (error instanceof ConvexError) {
    const data = error.data as { code?: string };
    return data.code;
  }
  return undefined;
}

describe("isToolOwner", () => {
  it("is true only for the listing owner", () => {
    expect(isToolOwner(owner, tool)).toBe(true);
    expect(isToolOwner(borrower, tool)).toBe(false);
  });
});

describe("loanRoleOf", () => {
  it("prefers owner and borrower over admin", () => {
    expect(loanRoleOf(owner, loan)).toBe("owner");
    expect(loanRoleOf(borrower, loan)).toBe("borrower");
    expect(loanRoleOf(admin, loan)).toBe("admin");
    expect(loanRoleOf(stranger, loan)).toBeNull();
  });

  it("treats an admin who owns the tool as owner", () => {
    expect(loanRoleOf({ _id: ownerId, role: "admin" }, loan)).toBe("owner");
  });
});

describe("assertCan", () => {
  const ownerOnly: LoanAction[] = ["approve", "decline", "markReturned"];

  it.each(ownerOnly)("lets the owner %s", (action) => {
    expect(assertCan(action, owner, loan)).toBe("owner");
  });

  it.each(ownerOnly)("rejects the borrower trying to %s", (action) => {
    try {
      assertCan(action, borrower, loan);
      throw new Error("expected FORBIDDEN");
    } catch (error) {
      expect(errorCode(error)).toBe("FORBIDDEN");
    }
  });

  it("lets owner and borrower cancel, and rejects admin and strangers", () => {
    expect(assertCan("cancel", owner, loan)).toBe("owner");
    expect(assertCan("cancel", borrower, loan)).toBe("borrower");
    for (const actor of [admin, stranger]) {
      try {
        assertCan("cancel", actor, loan);
        throw new Error("expected FORBIDDEN");
      } catch (error) {
        expect(errorCode(error)).toBe("FORBIDDEN");
      }
    }
  });

  it("lets owner, borrower, and admin view, and rejects a stranger", () => {
    expect(assertCan("view", owner, loan)).toBe("owner");
    expect(assertCan("view", borrower, loan)).toBe("borrower");
    expect(assertCan("view", admin, loan)).toBe("admin");
    try {
      assertCan("view", stranger, loan);
      throw new Error("expected FORBIDDEN");
    } catch (error) {
      expect(errorCode(error)).toBe("FORBIDDEN");
    }
  });
});
