import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { addIsoDays, DEFAULT_APP_TIMEZONE, today } from "../convex/lib/dates";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");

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

function keys(value: object): string[] {
  return Object.keys(value).sort();
}

async function setupBoard() {
  const t = convexTest(schema, modules);
  const asSara = t.withIdentity(sara);
  const asOmar = t.withIdentity(omar);
  const asLina = t.withIdentity(lina);
  await asSara.mutation(api.users.ensureMe, {});
  await asOmar.mutation(api.users.ensureMe, {});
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
    endDate: addIsoDays(startDate, 1),
    note: "Need it for a shelf.",
  });
  return { t, asSara, asOmar, asLina, toolId, loanId };
}

describe("DTO exact fields", () => {
  it("snapshots tool, user, and loan list DTOs", async () => {
    const board = await setupBoard();
    const ensured = await board.asSara.mutation(api.users.ensureMe, {});
    expect(keys(ensured)).toEqual(["id", "role"]);

    const me = await board.asSara.query(api.users.me, {});
    expect(keys(me)).toEqual(["displayName", "isTrustedLender", "role"]);

    const listed = await board.asSara.query(api.tools.list, {
      paginationOpts: page,
    });
    const card = listed.page.find((tool) => tool.id === board.toolId);
    if (!card) {
      throw new Error("expected card");
    }
    expect(keys(card)).toEqual([
      "availability",
      "category",
      "condition",
      "description",
      "id",
      "name",
      "owner",
    ]);
    expect(keys(card.owner)).toEqual(["displayName", "isMe", "isTrustedLender"]);
    expect(keys(card.availability)).toEqual(["state"]);

    const borrowed = await board.asOmar.query(api.tools.list, {
      paginationOpts: page,
    });
    const borrowedCard = borrowed.page.find((tool) => tool.id === board.toolId);
    expect(keys(borrowedCard ?? {})).toEqual([
      "availability",
      "category",
      "condition",
      "description",
      "id",
      "myOpenRequest",
      "name",
      "owner",
    ]);
    expect(keys(borrowedCard?.myOpenRequest ?? {})).toEqual(["loanId", "status"]);

    const detail = await board.asSara.query(api.tools.get, {
      toolId: board.toolId,
    });
    expect(keys(detail)).toEqual([
      "availability",
      "category",
      "condition",
      "description",
      "id",
      "name",
      "owner",
      "upcoming",
    ]);
    expect(detail.upcoming).toEqual([]);

    const mine = await board.asSara.query(api.tools.mine, {});
    const mineCard = mine.find((tool) => tool.id === board.toolId);
    expect(keys(mineCard ?? {})).toEqual([
      "availability",
      "category",
      "condition",
      "description",
      "id",
      "name",
      "owner",
      "pendingCount",
      "status",
    ]);

    const counts = await board.asSara.query(api.loans.counts, {});
    expect(keys(counts)).toEqual([
      "borrowingActive",
      "incomingPending",
      "lentOut",
      "lentOverdue",
      "listingsActive",
      "listingsAvailable",
    ]);

    const attention = await board.asSara.query(api.loans.attention, {});
    expect(keys(attention)).toEqual(["incoming", "overdue"]);
    expect(keys(attention.incoming[0] ?? {})).toEqual(["loan", "overlapsApproved"]);

    await board.asSara.mutation(api.loans.approve, { loanId: board.loanId });
    const agenda = await board.asOmar.query(api.loans.agenda, { days: 7 });
    const pickup = agenda.find((item) => item.kind === "pickup");
    expect(keys(pickup ?? {})).toEqual(["date", "kind", "loan"]);

    expect(JSON.stringify({ card, detail, mine, counts, attention, agenda })).not.toContain(
      "@",
    );
  });

  it("snapshots admin DTOs and an email automation row", async () => {
    const board = await setupBoard();
    const tools = await board.asLina.query(api.admin.listTools, {
      paginationOpts: page,
    });
    const tool = tools.page.find((row) => row.id === board.toolId);
    expect(keys(tool ?? {})).toEqual([
      "availability",
      "category",
      "id",
      "name",
      "owner",
      "status",
    ]);
    expect(keys(tool?.owner ?? {})).toEqual(["displayName", "isTrustedLender"]);

    const loans = await board.asLina.query(api.admin.listLoans, {
      status: "requested",
      paginationOpts: page,
    });
    const loan = loans.page.find((row) => row.id === board.loanId);
    expect(keys(loan ?? {})).toEqual([
      "borrowerName",
      "displayState",
      "endDate",
      "id",
      "ownerName",
      "startDate",
      "status",
      "toolName",
    ]);

    const lenders = await board.asLina.query(api.admin.listLenders, {});
    const lender = lenders.find((row) => row.displayName === "Sara K.");
    expect(keys(lender ?? {})).toEqual([
      "activeListings",
      "completedLoans",
      "displayName",
      "isTrustedLender",
      "userId",
    ]);

    const owner = await board.t.run(async (ctx) => {
      return await ctx.db
        .query("users")
        .withIndex("by_email", (q) => q.eq("email", "sara@example.com"))
        .unique();
    });
    if (!owner) {
      throw new Error("expected owner");
    }
    await board.asLina.mutation(api.admin.setTrustedLender, {
      userId: owner._id,
      trusted: true,
    });
    const audit = await board.asLina.query(api.admin.listAuditLog, {
      paginationOpts: page,
    });
    const trusted = audit.page.find((row) => row.action === "user.trusted_set");
    expect(keys(trusted ?? {})).toEqual([
      "action",
      "actorName",
      "createdAt",
      "id",
      "targetLabel",
      "targetType",
    ]);

    const counts = await board.asLina.query(api.admin.counts, {});
    expect(keys(counts)).toEqual([
      "activeLoans",
      "listings",
      "listingsRemoved",
      "openIssues",
      "overdue",
      "requestsWaiting",
    ]);

    const emails = await board.asLina.query(api.admin.automationLog, {
      kind: "recent_emails",
      paginationOpts: page,
    });
    const email = emails.page.find((row) => row.loanId === board.loanId);
    expect(keys(email ?? {})).toEqual([
      "at",
      "detail",
      "id",
      "kind",
      "loanId",
      "nextStep",
      "outboxId",
      "retryable",
      "stale",
      "state",
      "title",
      "tone",
      "toolName",
    ]);

    expect(JSON.stringify({ tools, loans, lenders, audit, counts, emails })).not.toContain(
      "@",
    );
  });
});
