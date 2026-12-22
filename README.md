<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/lendloop-logo-dark.svg">
    <img src="public/lendloop-logo.svg" alt="LendLoop" height="52">
  </picture>
</p>

<h1 align="center">LendLoop</h1>
<p align="center"><strong>Borrow what you need. Lend what you don't.</strong></p>

<p align="center">
  A neighborhood tool-lending board. Neighbors list tools, request them for a date range,
  approve or decline, and get email notifications and overdue reminders from n8n workflows.
</p>

<p align="center">
  <a href="https://github.com/mhuzaifadev/lend-loop/actions/workflows/ci.yml"><img src="https://github.com/mhuzaifadev/lend-loop/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
</p>

<p align="center">
  <a href="https://lendloop.mhuzaifa.com">Live demo</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#security-decisions">Security</a> ·
  <a href="n8n/README.md">n8n workflows</a> ·
  <a href="PRODUCTION.md">Production note</a>
</p>

<p align="center">
  <img src="public/screenshots/browse.png" alt="Browse page: search, category filters with counts, and tool cards showing availability and lender" width="100%">
</p>

**Stack:** Next.js 16 (App Router) · Clerk · Convex · n8n (self-hosted) · TypeScript · Tailwind v4 + shadcn/ui

---

## Contents

1. [What it does](#what-it-does)
2. [Screenshots](#screenshots)
3. [Architecture](#architecture)
4. [Roles and permissions](#roles-and-permissions)
5. [Security decisions](#security-decisions)
6. [Data minimization](#data-minimization)
7. [Local setup](#local-setup)
8. [Environment variables](#environment-variables)
9. [Convex API at a glance](#convex-api-at-a-glance)
10. [Testing](#testing)
11. [Demo script](#demo-script)
12. [Repository layout](#repository-layout)
13. [Known trade-offs](#known-trade-offs)
14. [How this was built](#how-this-was-built)

---

## What it does

**Public page.** The name, a tagline, a read-only list of available tools (**name and category only**, no owner details, straight from Convex) and a "Sign in to lend or borrow" button wired to Clerk.

**Signed-in users can**

- list a tool with name, category, condition and a short description;
- see all tools with availability (available, on loan, overdue), filtered by category or search;
- request a tool for a date range (preset chips such as "This weekend", a range calendar with taken days disabled, 14-day cap);
- approve or decline requests on their own tools, with pickup details attached to an approval;
- mark a loan returned;
- use **Home** (only what needs their attention), **Lending** (Incoming requests, My listings, Lent out, History) and **Borrowing** (My requests, Past);
- see automation activity on each loan, for example "Reminder sent today, 09:00".

**Admins can** remove any listing (with a reason), view all loans, and mark a lender as **Trusted Lender**. They also get an Automation tab to retry failed notifications and mark errors handled. Every admin action is written to an audit log.

**Automation (n8n).**

| Workflow | Trigger | What it does |
|---|---|---|
| **WF1 Loan notifications** | Signed webhook from Convex | Verifies the signature, drops replays, emails the right person, reports the result back to Convex |
| **WF2 Overdue reminders** | Daily 09:00 (`America/Chicago`) and a manual trigger | Asks Convex for overdue loans, emails each borrower, writes each result back |
| **WF3 Error handler** | n8n Error Trigger | Emails ops and records the failure in Convex so it shows in the admin Automation tab |

---

## Screenshots

<table>
  <tr>
    <td width="34%" rowspan="2" valign="top">
      <img src="public/screenshots/request.png" alt="Request panel for a ladder with date presets and a calendar" width="100%">
      <p><b>Request a tool.</b> Quick presets or a date range. Days already booked are crossed out, and the lender's email is never shown.</p>
    </td>
    <td width="66%" valign="top">
      <img src="public/screenshots/home.png" alt="Home page with counts, items needing attention, the next seven days and new tools" width="100%">
      <p><b>Home.</b> Only what needs attention, plus the week ahead.</p>
    </td>
  </tr>
  <tr>
    <td width="66%" valign="top">
      <img src="public/screenshots/admin.png" alt="Admin page with loan totals, open automation issues and a table of all loans" width="100%">
      <p><b>Admin.</b> All loans, listings, lenders, the audit log and automation issues.</p>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="public/screenshots/sign-in.png" alt="Clerk sign-in with Google, Apple or email" width="100%">
      <p><b>Sign in.</b> Clerk, with Google, Apple or email.</p>
    </td>
    <td width="50%" valign="top">
      <img src="public/screenshots/account.png" alt="Clerk account settings, with email addresses blurred" width="100%">
      <p><b>Account.</b> Profile and security are managed by Clerk. Email blurred here.</p>
    </td>
  </tr>
</table>

---

## Architecture

Convex owns every rule and every record. n8n only delivers messages and runs the schedule, and it never reads Convex tables directly. All traffic between them is HMAC-signed in both directions.

```mermaid
flowchart LR
  subgraph Browser
    UI["Next.js app<br/>(React, Tailwind)"]
  end
  subgraph Clerk
    AUTH["Sign-in and JWT"]
  end
  subgraph Convex["Convex (source of truth)"]
    FN["Queries and mutations<br/>RBAC, state machine, DTOs"]
    OUT[("notificationOutbox")]
    HTTP["HTTP routes /n8n/*<br/>HMAC verified"]
    CRON["Crons: outbox sweep,<br/>lease expiry, nonce cleanup"]
  end
  subgraph n8n["n8n (self-hosted)"]
    WF1["WF1 Loan notifications"]
    WF2["WF2 Overdue reminders"]
    WF3["WF3 Error handler"]
  end
  MAIL["SMTP (Mailpit locally)"]

  UI -- "Clerk JWT" --> FN
  UI <-- "sign in" --> AUTH
  AUTH -. "JWT issuer" .-> FN
  FN -- "same transaction" --> OUT
  OUT -- "deliver action<br/>signed POST" --> WF1
  WF1 --> MAIL
  WF1 -- "signed status" --> HTTP
  WF2 -- "signed: lease overdue loans" --> HTTP
  WF2 --> MAIL
  WF2 -- "signed result" --> HTTP
  WF1 -. "on failure" .-> WF3
  WF2 -. "on failure" .-> WF3
  WF3 -- "signed error report" --> HTTP
  WF3 --> MAIL
  CRON --> OUT
```

The browser talks to Convex directly. There are no Next.js route handlers or server actions for data. `src/proxy.ts` only redirects signed-out visitors for a better experience, and it is **not** a security boundary. Every Convex function checks the caller itself.

### A request becomes an email

The notification row is written in the same transaction as the loan change, so a notification can never be lost or sent for a change that did not happen (the transactional outbox pattern).

```mermaid
sequenceDiagram
  autonumber
  participant B as Borrower (browser)
  participant C as Convex
  participant N as n8n WF1
  participant M as SMTP
  participant O as Owner

  B->>C: loans.request(tool, dates)
  Note over C: Check identity, not own tool, dates valid,<br/>no overlap. Insert loan and outbox row in ONE transaction
  C-->>B: ok (UI updates live)
  C->>C: deliver action: claim the row (compare-and-set), build minimal payload
  C->>N: POST /webhook/lendloop/loan-events<br/>X-LendLoop-Signature: v1=HMAC(raw body)
  N->>N: verify HMAC, aud, sentAt (5 min), dedupe by eventId
  N-->>C: 202 accepted
  Note over C: outbox status: accepted
  N->>M: email (first names, tool, dates, link)
  M-->>O: "Bilal wants to borrow your ladder"
  N->>C: POST /n8n/notification-status (signed, eventId)
  Note over C: outbox status: notified, shown on the loan
```

If n8n is down or returns an error, Convex retries with backoff (30 s, 2 min, 10 min, 30 min, 2 h, plus up to 20 % jitter). After five attempts the row is marked `failed`, an error row is written, and an admin can retry it from the Automation tab. A cron sweeps rows that got stuck.

### Overdue reminders

```mermaid
sequenceDiagram
  autonumber
  participant S as n8n WF2 (09:00 daily)
  participant C as Convex
  participant M as SMTP

  S->>C: POST /n8n/overdue-loans (signed, asOfDate, runId)
  Note over C: Find approved loans past end date.<br/>Lease each one at most once per loan per day<br/>(reminderKey = loanId:date)
  C-->>S: items (first name, email, tool, due date, days overdue, link)
  loop each item, in batches of 10
    S->>M: reminder email to the borrower
    S->>C: POST /n8n/reminders (signed, reminderKey, sent or failed)
  end
  Note over S: Running the workflow twice the same day sends nothing the second time.<br/>A "sending" lease older than 30 min becomes "unknown" and raises an error row.
```

### Loan lifecycle

"Upcoming", "On loan" and "Overdue" are derived from dates at read time, so they can never go stale. Only these states are stored.

```mermaid
stateDiagram-v2
  [*] --> requested: borrower requests
  requested --> approved: owner approves
  requested --> declined: owner declines
  requested --> cancelled: borrower cancels<br/>or system (dates taken)
  approved --> returned: owner marks returned
  approved --> cancelled: either party, before start date
  declined --> [*]
  cancelled --> [*]
  returned --> [*]
```

When an owner approves a request, any competing request for overlapping dates is cancelled by the system (`cancelledBy: "system"`), and the borrower sees "Those dates were taken".

### Data model

```mermaid
erDiagram
  users ||--o{ tools : owns
  users ||--o{ loans : "borrows / lends"
  tools ||--o{ loans : "is lent in"
  loans ||--o{ notificationOutbox : triggers
  loans ||--o{ reminders : "gets daily"
  users ||--o{ auditLog : "admin actions"

  users {
    string tokenIdentifier
    string displayName
    string email
    string role "user | admin"
    boolean isTrustedLender
  }
  tools {
    string name
    string category
    string condition
    string status "active | removed"
    string availability "available | on_loan"
  }
  loans {
    string startDate "YYYY-MM-DD"
    string endDate "YYYY-MM-DD"
    string status "requested | approved | declined | cancelled | returned"
    string cancelledBy "borrower | owner | system | admin"
  }
  notificationOutbox {
    string eventId
    string eventType
    string status "pending | sending | accepted | notified | failed"
    number attempts
  }
  reminders {
    string reminderKey "loanId:date"
    string status "sending | sent | failed | unknown"
  }
```

Supporting tables: `automationErrors` (failures reported by n8n or by outbox delivery), `webhookNonces` (replay protection, cleaned daily) and `auditLog` (admin and system actions). Dates are plain `YYYY-MM-DD` strings in one app timezone (`APP_TIMEZONE`, `America/Chicago`), which avoids timezone drift in "is it overdue" logic.

---

## Roles and permissions

Two roles, stored in Convex: `user` and `admin`. Admin can only be granted from the command line (an internal mutation that no browser can call).

| Action | Anonymous | Signed-in user | Tool owner | Borrower | Admin |
|---|:--:|:--:|:--:|:--:|:--:|
| See public list (name and category) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Browse all tools with availability | ❌ | ✅ | ✅ | ✅ | ✅ |
| List a tool (max 50 active) | ❌ | ✅ | ✅ | ✅ | ✅ |
| Edit or delete a tool | ❌ | ❌ | ✅ own only¹ | ❌ | ❌ |
| Remove any listing | ❌ | ❌ | ❌ | ❌ | ✅ (reason, audited) |
| Request to borrow | ❌ | ✅ not own tool | ❌ | ✅ | ✅ |
| Approve or decline a request | ❌ | ❌ | ✅ | ❌ | ❌ |
| Cancel | ❌ | ❌ | ✅ approved, before start | ✅ own request | ❌ |
| Mark returned | ❌ | ❌ | ✅ | ❌ | ❌ |
| View a loan | ❌ | ❌ | ✅ | ✅ | ✅ |
| View all loans | ❌ | ❌ | ❌ | ❌ | ✅ |
| Mark Trusted Lender | ❌ | ❌ | ❌ | ❌ | ✅ (audited) |
| Retry notification, resolve automation error | ❌ | ❌ | ❌ | ❌ | ✅ (audited) |
| Change a role | CLI only | CLI only | CLI only | CLI only | CLI only |

¹ A tool can't be deleted while an approved loan is open ("You can delete it once it's back").

---

## Security decisions

### Access control is enforced in Convex, not in the UI

- **Wrappers, not ad-hoc checks.** Every public function is built with `publicQuery`, `userQuery`, `userMutation`, `adminQuery` or `adminMutation` from `convex/lib/functions.ts`. The wrapper loads the caller from the Clerk JWT and puts it in `ctx.user`. A source-level test **fails the build if any exported Convex function is not built with one of these wrappers**, so a new unprotected function cannot be added by accident.
- **Identity never comes from arguments.** No function accepts a `userId`, `ownerId`, `borrowerId` or `role` argument, except the admin function that names its target user. The actor is always `ctx.user`.
- **Resource checks and the state machine run inside the same transaction as the write** (`assertCan` and `assertTransition` in `convex/lib/`), so a check and its write cannot be separated by a race.
- **Typed errors.** `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `INVALID` and `CONFLICT`. A loan you are not part of looks exactly like a loan that does not exist (`NOT_FOUND`), so ids cannot be probed.
- **DTOs only.** Functions return small mapped objects, never raw documents. Tests assert the exact field list of every DTO, so adding a field (for example an email) breaks a test on purpose.
- **Roles live in Convex**, not in Clerk metadata, and `admin:setRole` is an internal mutation callable only from the CLI.

### The n8n integration is signed in both directions

| | Convex → n8n | n8n → Convex |
|---|---|---|
| Endpoint | `POST /webhook/lendloop/loan-events` | `POST /n8n/overdue-loans`, `/n8n/reminders`, `/n8n/notification-status`, `/n8n/workflow-errors` |
| Signature | `X-LendLoop-Signature: v1=<hex HMAC-SHA256 of the exact raw body>` | same scheme |
| Secret | `CONVEX_TO_N8N_SECRET` | `N8N_TO_CONVEX_SECRET` (a different secret) |
| Signed body carries | `v`, `aud`, `requestId`, `sentAt` | same |
| Audience check | `n8n:loan-events` | one audience per route (for example `convex:reminders`) so a captured request cannot be replayed against another endpoint |
| Freshness | `sentAt` within 5 minutes | within 5 minutes |
| Replay protection | `eventId` stored in an n8n data table | `requestId` stored in `webhookNonces` (Convex), cleaned daily |
| Failure response | `401` with the same body for every check | `401` with an **empty** body for every check, so a caller learns nothing about which check failed |
| Compare | constant-time | constant-time |
| Max body | n/a | 32 KB |

- **Secrets live in n8n credentials and Convex environment variables.** They never appear in code, in `.env.example`, or in the exported workflow JSON. `scripts/check-workflow-secrets.mjs` scans the exported JSON for secret-looking values (64-hex strings, key names such as `secret` or `token`, real-looking emails) and runs in CI.
- **n8n signs and verifies with the Crypto node and a credential**, not with a secret typed into a Code node or read from `$env`.
- **Rotation.** Convex accepts `N8N_TO_CONVEX_SECRET_PREVIOUS` alongside the current inbound secret, so the n8n → Convex direction rotates with no downtime. The Convex → n8n direction is a two-step swap (update the n8n credential, then the Convex variable). The outbox re-signs on every retry, so anything that fails during the swap is delivered on its next attempt.

### Idempotent write-backs

| Write-back | Idempotency key | Effect of a retry |
|---|---|---|
| Notification status | `eventId` | Second call returns `duplicate: true`, no change |
| Reminder result | `loanId:asOfDate` | Second call is a no-op, no second reminder |
| Workflow error | `workflowId:executionId` | Updates the same row, no duplicate |
| Any signed request | `requestId` | A reused id returns `200 { duplicate: true }` without running the handler |
| Outbound delivery | claim with compare-and-set on the outbox row | Two concurrent deliveries cannot both send |

### Failures are always visible

Nothing fails silently. Failures surface in four places:

1. **Convex outbox:** retries with backoff, then `failed` with a sanitized error and an `automationErrors` row.
2. **n8n node retries:** the email and HTTP nodes retry with a wait between tries before giving up.
3. **WF3 error workflow:** every failed WF1 or WF2 run emails ops and reports to Convex.
4. **Admin → Automation tab:** open issues with **Retry**, **Mark handled** and an "Open in n8n" link. Retry is idempotent and writes an audit row.

Error text is sanitized before it is stored: email addresses are replaced with `[email]` and the message is truncated.

---

## Data minimization

| Who | Sees | Never sees |
|---|---|---|
| Anonymous visitor | Tool **name and category** of available tools | Owner, description, condition, dates, anything else |
| Signed-in neighbor | Owner as **first name + last initial**, Trusted Lender badge, tool details, availability | Anyone's email address |
| Borrower | Their own requests, pickup note after approval, automation events meant for them (for example reminders) | The owner's email, the owner's other loans |
| Owner | Requests for their tools, borrower first name + last initial, request note | The borrower's email |
| **n8n** | Recipient first name and email (to send to), the other party's first name, tool name, dates, a link, and a handoff note on approvals | Request notes, user ids, any other party's email, role, anything not needed to write one email |
| Admin | All loans and listings, audit log | (admins see more, and every admin action is logged) |

Pickup is coordinated with an owner-written pickup note instead of sharing phone numbers or emails. The outbox stores references (loan id, event type), not message content. Webhook nonces are deleted after 24 hours.

---

## Local setup

**Prerequisites:** Node 22+, pnpm 12 (`corepack enable` picks the right version from `package.json`), Docker, and free accounts on [Clerk](https://clerk.com) and [Convex](https://convex.dev). For n8n to receive webhooks from Convex (which runs in the cloud) you need a public HTTPS URL for your local n8n, for example `cloudflared tunnel --url http://localhost:5678`.

### 1. App and Convex

```bash
git clone https://github.com/mhuzaifadev/lend-loop.git && cd lend-loop
corepack enable && pnpm install
cp .env.example .env.local
```

**Clerk.** Create an application and enable email (and Google if you like). Then:

1. Go to **Integrations → Convex** and activate it. Copy the **Frontend API URL** (it looks like `https://<name>.clerk.accounts.dev`).
2. Check the session token contains `email` and `name` claims (**Sessions → Customize session token**).
3. Put the publishable key and secret key in `.env.local`.

**Convex.**

```bash
npx convex dev    # log in, creates a dev deployment, writes NEXT_PUBLIC_CONVEX_URL to .env.local. Leave it running.
```

In another terminal, set the deployment variables (values are not read from `.env.local`):

```bash
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<name>.clerk.accounts.dev
npx convex env set APP_URL http://localhost:3000
npx convex env set APP_TIMEZONE America/Chicago
```

Generate the two signing secrets **without printing them**, and put each in Convex (you'll paste the same values into n8n credentials in step 3):

```bash
openssl rand -hex 32 | pbcopy && npx convex env set CONVEX_TO_N8N_SECRET "$(pbpaste)"   # Linux: use xclip or wl-copy instead of pbcopy
openssl rand -hex 32 | pbcopy && npx convex env set N8N_TO_CONVEX_SECRET "$(pbpaste)"
```

Keep both values in a password manager until n8n is set up. Then start the app:

```bash
pnpm dev          # http://localhost:3000
```

Sign in once, then make yourself admin (use the email you signed in with):

```bash
npx convex run admin:setRole '{"email":"you@example.com","role":"admin"}'
```

### 2. n8n and Mailpit

```bash
cp infra/.env.example infra/.env
# fill N8N_ENCRYPTION_KEY, POSTGRES_PASSWORD, N8N_RUNNERS_AUTH_TOKEN (each: openssl rand -hex 32)
# set LENDLOOP_CONVEX_SITE_URL to your deployment's .convex.site URL (not .convex.cloud)
docker compose -f infra/docker-compose.yml up -d
```

- n8n: http://localhost:5678 (create the owner account on first visit)
- Mailpit (every email lands here): http://127.0.0.1:8025

### 3. Credentials, workflows, tunnel

Follow **[n8n/README.md](n8n/README.md)**. In short:

1. Create the credentials `LendLoop Inbound HMAC`, `LendLoop Outbound HMAC` and `LendLoop SMTP (Mailpit)`.
2. Create the data table `processed_events`.
3. Import the three workflows (WF3 first), set WF3 as the error workflow of WF1 and WF2, and **publish** all three.
4. Start the tunnel and point Convex at it:

```bash
cloudflared tunnel --url http://localhost:5678
npx convex env set LENDLOOP_N8N_HOOK_URL https://<random>.trycloudflare.com   # base URL only, no path
```

### 4. Check it works

- Sign in with two accounts (two browser profiles). Account A lists a tool, account B requests it. The email appears in Mailpit within seconds and the loan page shows it as sent.
- Run WF2 manually in n8n with an overdue loan to see a reminder, then run it again to see that nothing is sent twice. The full walkthrough is in the [demo script](#demo-script).

> Convex runs in the cloud, so it can only reach n8n through a public URL. Without the tunnel, requests still work in the app and notifications queue as `pending`, then retry once the URL is set.

---

## Environment variables

| Variable | Where | Secret | Purpose |
|---|---|:--:|---|
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` (written by `convex dev`) | no | Convex client URL |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | no | Clerk frontend key |
| `CLERK_SECRET_KEY` | `.env.local` | **yes** | Clerk server key (used by `src/proxy.ts`) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `..._SIGN_UP_URL`, `..._FALLBACK_REDIRECT_URL` | `.env.local` | no | Routes (defaults in `.env.example`) |
| `NEXT_PUBLIC_APP_URL` | `.env.local` | no | Optional. Base URL for link previews (`og:image`). Defaults to the demo URL |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | no | Lets Convex validate Clerk JWTs (required) |
| `APP_URL` | Convex env | no | Base URL for links in emails |
| `APP_TIMEZONE` | Convex env | no | Defines "today" for loans. Default `America/Chicago` |
| `LENDLOOP_N8N_HOOK_URL` | Convex env | no | Public base URL of n8n (no path) |
| `CONVEX_TO_N8N_SECRET` | Convex env **and** n8n credential | **yes** | Signs Convex → n8n requests |
| `N8N_TO_CONVEX_SECRET` | Convex env **and** n8n credential | **yes** | Verifies n8n → Convex requests |
| `N8N_TO_CONVEX_SECRET_PREVIOUS` | Convex env | **yes** | Optional, accepted during rotation |
| `OUTBOX_FAST_RETRY` | Convex env | no | `1` shortens retries to seconds. **Testing only, leave unset** |
| `N8N_ENCRYPTION_KEY` | `infra/.env` | **yes** | Encrypts n8n credentials at rest. Do not change after first start |
| `N8N_RUNNERS_AUTH_TOKEN` | `infra/.env` | **yes** | Shared secret between n8n and its task runner |
| `POSTGRES_PASSWORD` | `infra/.env` | **yes** | n8n database |
| `N8N_PUBLIC_URL` | `infra/.env` | no | Public URL n8n shows for webhooks (your tunnel URL, with trailing slash) |
| `APP_TIMEZONE` | `infra/.env` | no | Must match Convex. Copied to n8n's timezone variables |
| `LENDLOOP_CONVEX_SITE_URL` | `infra/.env` | no | `https://<deployment>.convex.site`, used by workflows to call Convex |
| `LENDLOOP_APP_URL`, `LENDLOOP_OPS_EMAIL` | `infra/.env` | no | Links in emails, address for error alerts |

No secret is committed. `.env*` files are git-ignored (only the `.example` files are tracked), and the exported workflows reference credentials by name only.

---

## Convex API at a glance

| Module | Functions |
|---|---|
| `users` | `ensureMe` (create or refresh the Convex user from the Clerk identity), `me` |
| `tools` | `listPublic` (anonymous, name and category only), `list`, `counts`, `get`, `mine`, `create`, `update`, `remove` |
| `loans` | `request`, `cancel`, `approve`, `decline`, `markReturned`, `myRequests`, `incoming`, `get`, `counts`, `attention`, `agenda` |
| `admin` | `listTools`, `listLoans`, `listLenders`, `listAuditLog`, `counts`, `setTrustedLender`, `removeTool`, `automationLog`, `resolveAutomationError`, `retryNotification`, and the CLI-only `setRole` |
| `notifications` (internal) | `buildPayload`, `markSending`, `deliver`, `markAccepted`, `markRetry`, `markFailed`, `sweepOutbox`, `recordStatus` |
| `reminders` (internal) | `leaseOverdue`, `recordResult`, `expireStaleLeases` |
| `integration` (internal) | `consumeNonce`, `recordWorkflowError`, `cleanupNonces` |
| `http` | `GET /health`, `POST /n8n/overdue-loans`, `/n8n/reminders`, `/n8n/notification-status`, `/n8n/workflow-errors` |
| `crons` | outbox sweep every 5 min, stale reminder leases hourly, nonce cleanup daily |

---

## Testing

```bash
pnpm test        # Vitest + convex-test
pnpm lint
pnpm typecheck
pnpm build
node scripts/check-workflow-secrets.mjs
```

None of these need a Clerk key, a Convex deployment or a secret. CI (`.github/workflows/ci.yml`) runs all five on every push.

The suite covers:

- **RBAC matrix:** every public function run as anonymous, stranger, owner, borrower and admin, asserting allowed, `FORBIDDEN`, `NOT_FOUND` or `UNAUTHENTICATED`.
- **Wrapper guard:** fails if an exported Convex function is not built with a wrapper from `convex/lib/functions.ts`.
- **Loan rules and state machine:** every status against every action, overlaps, the 14-day cap, own-tool requests, auto-cancel of competing requests.
- **HMAC and inbound routes:** tampered body, wrong secret, previous secret, stale `sentAt`, wrong `aud`, replayed `requestId`, oversized or unsigned requests.
- **Idempotency:** duplicate reminders, status callbacks and error reports; concurrent lease and concurrent outbox claim.
- **Outbox:** backoff schedule, retry versus fail-fast on 4xx, the allow-listed payload fields.
- **DTO shape:** exact key lists, so a leaked field fails a test.
- **Dates:** overdue and "today" computed in the app timezone around midnight.

Helper scripts for manual checks:

```bash
# Print a signed curl command for a Convex /n8n/* route (use --bad-secret or --stale to see 401, --request-id to test replay)
N8N_TO_CONVEX_SECRET=... CONVEX_SITE_URL=https://<deployment>.convex.site node scripts/sign-request.mjs reminders

# Local stand-in for WF1 that verifies Convex's signature (test delivery before n8n exists)
CONVEX_TO_N8N_SECRET=... node scripts/mock-n8n.mjs
```

---

## Demo script

About five minutes with two browser profiles (A is a lender, B a borrower, and A is also an admin) and Mailpit open.

1. **Public page.** Signed out, open the home page. The list shows tool names and categories only. In the browser's Network tab, the Convex response contains no owner or description fields.
2. **List a tool (A).** Lending → List a tool. Preview updates live.
3. **Request (B).** Browse, filter by category, open the tool, tap "This weekend", send. B's Borrowing page and A's Home update with no reload.
4. **Email 1.** Mailpit shows "B wants to borrow your tool". The loan page shows an automatic "Request email sent" entry for A.
5. **Approve (A)** with a pickup note. B gets the approval email with the note. Try requesting the same dates from a third account first and watch it become "Cancelled: those dates were taken" when A approves.
6. **Overdue.** In the Convex dashboard, edit that loan's `endDate` to yesterday (in the app timezone). In n8n, open WF2 and run it manually. Mailpit shows one reminder, and B's loan shows "Reminder sent". Run WF2 again: it reports nothing overdue and sends no second email.
7. **Failure and recovery.** `docker compose -f infra/docker-compose.yml stop mailpit`, then send another request. WF1 retries, fails visibly and WF3 reports it. In the app, Admin → Automation shows the failed delivery. Start Mailpit again and press **Retry**: the email arrives and the item clears.
8. **Admin.** Remove a listing with a reason, mark a lender Trusted Lender (the badge appears in Browse), and open the Audit log to see both actions.
9. **RBAC.** As a normal user, open `/admin`: "Page not found". `pnpm test` runs the RBAC matrix that proves the same at the function level.

---

## Repository layout

```
convex/
  schema.ts, crons.ts, http.ts       data model, schedules, signed /n8n/* routes
  users.ts, tools.ts, loans.ts       user-facing functions
  admin.ts                           admin functions and the CLI-only setRole
  notifications.ts, reminders.ts,
  integration.ts                     outbox, overdue leases, nonces, error intake (internal)
  lib/                               wrappers, permissions, state machine, HMAC, dates, DTOs, validators
src/
  app/                               routes: landing, sign-in/up, home, browse, lending, borrowing, loans, admin
  components/                        shell, tools, loans, admin, home
  proxy.ts                           UX redirect for signed-out visitors (not a security boundary)
n8n/
  workflows/                         exported WF1, WF2, WF3 (no secrets)
  contracts/                         example payloads and email copy
  README.md                          workflow documentation and setup
infra/
  docker-compose.yml                 n8n 3.6.8 + task runner + Postgres + Mailpit
  docker-compose.server.yml          the same stack for a server behind a reverse proxy
  n8n-task-runners.json              allow-lists `crypto` for Code nodes
scripts/                             sign-request, mock-n8n, check-workflow-secrets, build-n8n-workflows, deploy
tests/                               Vitest suites
PRODUCTION.md                        what I would change to run this in production
```

---

## Known trade-offs

I would rather you hear these from me:

- **`N8N_BLOCK_ENV_ACCESS_IN_NODE=false`.** Workflows read three non-secret URLs through `$env`. With that flag off, any expression in n8n can read every container environment variable (including the encryption key). The mitigation is that only people who can edit workflows can write expressions, and Code nodes run in an external task runner that only receives an allow-listed set of variables. In production I would remove the flag and inject the URLs another way ([PRODUCTION.md](PRODUCTION.md)).
- **The exported workflows reference credentials and the error workflow by id** from my n8n instance. After importing them into a fresh n8n you reattach the three credentials and set the error workflow once ([n8n/README.md](n8n/README.md#4-import-the-workflows)). Secrets are never in the files, but ids are instance-specific.
- **WF2 hard-codes `America/Chicago`** in its date Code node and workflow timezone. Change both together if you change `APP_TIMEZONE`.
- **Mock email.** Emails go to Mailpit and the sender is a placeholder address. Production would use a transactional provider with its own idempotency key.
- **Demo deployment uses development instances** of Clerk and Convex.
- **Mailpit keeps messages in memory**, so restarting it clears the inbox.

---

## How this was built

I used LLMs (Claude and Cursor) heavily for planning, code, tests and documentation. I directed the work, made the product and infrastructure decisions, and tested the result.

---

<p align="center">Built by <a href="https://mhuzaifa.com">M. Huzaifa Shahbaz</a>.</p>
