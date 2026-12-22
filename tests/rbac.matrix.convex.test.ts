import { convexTest } from "convex-test";
import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { addIsoDays, DEFAULT_APP_TIMEZONE, today } from "../convex/lib/dates";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");

const actors = ["anon", "stranger", "owner", "borrower", "admin"] as const;
type Actor = (typeof actors)[number];
type Outcome =
  | "ok"
  | "null"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID"
  | "CONFLICT";

function errorCode(error: unknown): string | undefined {
  if (error instanceof ConvexError) {
    const data = error.data as { code?: string };
    return data.code;
  }
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: { code?: string } }).data;
    return data?.code;
  }
  return undefined;
}

async function expectCode(promise: Promise<unknown>, code: string) {
  try {
    await promise;
    throw new Error(`expected ${code}`);
  } catch (error) {
    if (error instanceof Error && error.message === `expected ${code}`) {
      throw error;
    }
    expect(errorCode(error)).toBe(code);
  }
}

const sara = {
  subject: "user_sara",
  tokenIdentifier: "https://clerk.example|user_sara",
  email: "sara@example.com",
  givenName: "Sara",
  familyName: "Khan",
  name: "Sara Khan",
};

const omar = {
  subject: "user_omar",
  tokenIdentifier: "https://clerk.example|user_omar",
  email: "omar@example.com",
  givenName: "Omar",
  familyName: "Raza",
  name: "Omar Raza",
};

const zoya = {
  subject: "user_zoya",
  tokenIdentifier: "https://clerk.example|user_zoya",
  email: "zoya@example.com",
  givenName: "Zoya",
  familyName: "Ahmed",
  name: "Zoya Ahmed",
};

const lina = {
  subject: "user_lina",
  tokenIdentifier: "https://clerk.example|user_lina",
  email: "lina@example.com",
  givenName: "Lina",
  familyName: "Malik",
  name: "Lina Malik",
};

const listing = {
  name: "Cordless drill",
  category: "power_tools" as const,
  condition: "good" as const,
  description: "Two batteries and a charger.",
};

const page = { numItems: 10, cursor: null };

function todayIso(): string {
  return today(DEFAULT_APP_TIMEZONE, Date.now());
}

async function setupBoard() {
  const t = convexTest(schema, modules);
  const asSara = t.withIdentity(sara);
  const asOmar = t.withIdentity(omar);
  const asZoya = t.withIdentity(zoya);
  const asLina = t.withIdentity(lina);
  await asSara.mutation(api.users.ensureMe, {});
  await asOmar.mutation(api.users.ensureMe, {});
  await asZoya.mutation(api.users.ensureMe, {});
  await asLina.mutation(api.users.ensureMe, {});
  await t.mutation(internal.admin.setRole, {
    email: "lina@example.com",
    role: "admin",
  });
  const toolId = await asSara.mutation(api.tools.create, listing);
  const startDate = addIsoDays(todayIso(), 2);
  const loanId = await asOmar.mutation(api.loans.request, {
    toolId,
    startDate,
    endDate: addIsoDays(startDate, 2),
  });
  const ids = await t.run(async (ctx) => {
    const owner = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", "sara@example.com"))
      .unique();
    const outbox = await ctx.db
      .query("notificationOutbox")
      .withIndex("by_loan", (q) => q.eq("loanId", loanId))
      .unique();
    const errorId = await ctx.db.insert("automationErrors", {
      errorKey: "wf:matrix",
      workflowName: "LendLoop WF1 Loan notifications",
      executionId: "matrix",
      message: "Email failed",
      createdAt: Date.now(),
    });
    if (!owner || !outbox) {
      throw new Error("expected fixture rows");
    }
    return { ownerId: owner._id, outboxId: outbox._id, errorId };
  });
  return { t, asSara, asOmar, asZoya, asLina, toolId, loanId, ...ids };
}

type Board = Awaited<ReturnType<typeof setupBoard>>;

function caller(board: Board, actor: Actor) {
  switch (actor) {
    case "anon":
      return board.t;
    case "stranger":
      return board.asZoya;
    case "owner":
      return board.asSara;
    case "borrower":
      return board.asOmar;
    case "admin":
      return board.asLina;
    default: {
      const exhaustive: never = actor;
      return exhaustive;
    }
  }
}

const signedIn = {
  anon: "UNAUTHENTICATED",
  stranger: "ok",
  owner: "ok",
  borrower: "ok",
  admin: "ok",
} as const satisfies Record<Actor, Outcome>;

const adminOnly = {
  anon: "UNAUTHENTICATED",
  stranger: "FORBIDDEN",
  owner: "FORBIDDEN",
  borrower: "FORBIDDEN",
  admin: "ok",
} as const satisfies Record<Actor, Outcome>;

const ownerTool = {
  anon: "UNAUTHENTICATED",
  stranger: "FORBIDDEN",
  owner: "ok",
  borrower: "FORBIDDEN",
  admin: "FORBIDDEN",
} as const satisfies Record<Actor, Outcome>;

function requestedLoan(
  action: "approve" | "decline" | "cancel" | "markReturned",
): Record<Actor, Outcome> {
  if (action === "approve" || action === "decline") {
    return {
      anon: "UNAUTHENTICATED",
      stranger: "NOT_FOUND",
      owner: "ok",
      borrower: "FORBIDDEN",
      admin: "FORBIDDEN",
    };
  }
  if (action === "cancel") {
    return {
      anon: "UNAUTHENTICATED",
      stranger: "NOT_FOUND",
      owner: "FORBIDDEN",
      borrower: "ok",
      admin: "FORBIDDEN",
    };
  }
  return {
    anon: "UNAUTHENTICATED",
    stranger: "NOT_FOUND",
    owner: "CONFLICT",
    borrower: "FORBIDDEN",
    admin: "FORBIDDEN",
  };
}

const cases: Array<{
  name: string;
  allow: Record<Actor, Outcome>;
  run: (board: Board, actor: Actor) => Promise<unknown>;
}> = [
  {
    name: "tools.listPublic",
    allow: {
      anon: "ok",
      stranger: "ok",
      owner: "ok",
      borrower: "ok",
      admin: "ok",
    },
    run: (board, actor) => caller(board, actor).query(api.tools.listPublic, {}),
  },
  {
    name: "users.ensureMe",
    allow: signedIn,
    run: (board, actor) => caller(board, actor).mutation(api.users.ensureMe, {}),
  },
  {
    name: "users.me",
    allow: signedIn,
    run: (board, actor) => caller(board, actor).query(api.users.me, {}),
  },
  {
    name: "tools.list",
    allow: signedIn,
    run: (board, actor) =>
      caller(board, actor).query(api.tools.list, { paginationOpts: page }),
  },
  {
    name: "tools.counts",
    allow: signedIn,
    run: (board, actor) => caller(board, actor).query(api.tools.counts, {}),
  },
  {
    name: "tools.get",
    allow: signedIn,
    run: (board, actor) =>
      caller(board, actor).query(api.tools.get, { toolId: board.toolId }),
  },
  {
    name: "tools.mine",
    allow: signedIn,
    run: (board, actor) => caller(board, actor).query(api.tools.mine, {}),
  },
  {
    name: "tools.create",
    allow: signedIn,
    run: (board, actor) => caller(board, actor).mutation(api.tools.create, listing),
  },
  {
    name: "tools.update",
    allow: ownerTool,
    run: (board, actor) =>
      caller(board, actor).mutation(api.tools.update, {
        toolId: board.toolId,
        ...listing,
        name: "Updated drill",
      }),
  },
  {
    name: "tools.remove",
    allow: ownerTool,
    run: (board, actor) =>
      caller(board, actor).mutation(api.tools.remove, { toolId: board.toolId }),
  },
  {
    name: "loans.request",
    allow: {
      anon: "UNAUTHENTICATED",
      stranger: "ok",
      owner: "INVALID",
      borrower: "CONFLICT",
      admin: "ok",
    },
    run: (board, actor) => {
      const startDate = addIsoDays(todayIso(), 6);
      return caller(board, actor).mutation(api.loans.request, {
        toolId: board.toolId,
        startDate,
        endDate: startDate,
      });
    },
  },
  {
    name: "loans.approve",
    allow: requestedLoan("approve"),
    run: (board, actor) =>
      caller(board, actor).mutation(api.loans.approve, { loanId: board.loanId }),
  },
  {
    name: "loans.decline",
    allow: requestedLoan("decline"),
    run: (board, actor) =>
      caller(board, actor).mutation(api.loans.decline, { loanId: board.loanId }),
  },
  {
    name: "loans.cancel",
    allow: requestedLoan("cancel"),
    run: (board, actor) =>
      caller(board, actor).mutation(api.loans.cancel, { loanId: board.loanId }),
  },
  {
    name: "loans.markReturned",
    allow: requestedLoan("markReturned"),
    run: (board, actor) =>
      caller(board, actor).mutation(api.loans.markReturned, {
        loanId: board.loanId,
      }),
  },
  {
    name: "loans.get",
    allow: {
      anon: "UNAUTHENTICATED",
      stranger: "null",
      owner: "ok",
      borrower: "ok",
      admin: "ok",
    },
    run: (board, actor) =>
      caller(board, actor).query(api.loans.get, { loanId: board.loanId }),
  },
  {
    name: "loans.myRequests",
    allow: signedIn,
    run: (board, actor) =>
      caller(board, actor).query(api.loans.myRequests, { filter: "open" }),
  },
  {
    name: "loans.incoming",
    allow: signedIn,
    run: (board, actor) =>
      caller(board, actor).query(api.loans.incoming, { filter: "pending" }),
  },
  {
    name: "loans.counts",
    allow: signedIn,
    run: (board, actor) => caller(board, actor).query(api.loans.counts, {}),
  },
  {
    name: "loans.attention",
    allow: signedIn,
    run: (board, actor) => caller(board, actor).query(api.loans.attention, {}),
  },
  {
    name: "loans.agenda",
    allow: signedIn,
    run: (board, actor) =>
      caller(board, actor).query(api.loans.agenda, { days: 7 }),
  },
  {
    name: "admin.listTools",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).query(api.admin.listTools, { paginationOpts: page }),
  },
  {
    name: "admin.listLoans",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).query(api.admin.listLoans, { paginationOpts: page }),
  },
  {
    name: "admin.listLenders",
    allow: adminOnly,
    run: (board, actor) => caller(board, actor).query(api.admin.listLenders, {}),
  },
  {
    name: "admin.listAuditLog",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).query(api.admin.listAuditLog, { paginationOpts: page }),
  },
  {
    name: "admin.counts",
    allow: adminOnly,
    run: (board, actor) => caller(board, actor).query(api.admin.counts, {}),
  },
  {
    name: "admin.automationLog",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).query(api.admin.automationLog, {
        kind: "errors",
        paginationOpts: page,
      }),
  },
  {
    name: "admin.setTrustedLender",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).mutation(api.admin.setTrustedLender, {
        userId: board.ownerId,
        trusted: true,
      }),
  },
  {
    name: "admin.removeTool",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).mutation(api.admin.removeTool, {
        toolId: board.toolId,
        reason: "Duplicate listing",
      }),
  },
  {
    name: "admin.resolveAutomationError",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).mutation(api.admin.resolveAutomationError, {
        errorId: board.errorId,
      }),
  },
  {
    name: "admin.retryNotification",
    allow: adminOnly,
    run: (board, actor) =>
      caller(board, actor).mutation(api.admin.retryNotification, {
        outboxId: board.outboxId,
      }),
  },
];

describe("public function RBAC matrix", () => {
  for (const entry of cases) {
    for (const actor of actors) {
      const outcome = entry.allow[actor];
      it(`${entry.name} as ${actor} -> ${outcome}`, async () => {
        const board = await setupBoard();
        const run = entry.run(board, actor);
        if (outcome === "ok") {
          await run;
          return;
        }
        if (outcome === "null") {
          expect(await run).toBeNull();
          return;
        }
        await expectCode(run, outcome);
      });
    }
  }
});
