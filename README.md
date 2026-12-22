<img src="brand/lendloop-logo.svg" alt="LendLoop" height="48">

# LendLoop

**Borrow what you need. Lend what you don't.**

A neighborhood tool-lending board. Neighbors list tools, request them for a date range, approve or decline requests, and get email notifications and overdue reminders handled by n8n.

Stack: Next.js 16 (App Router), Clerk, Convex, n8n, TypeScript, Tailwind v4 + shadcn/ui, Geist

> Status: Next.js scaffold is in the repo. Convex, Clerk, and n8n are not wired yet. The `docs/` folder and `design/prototype.html` are the source of truth for the build.

## Contents
- [Quick start](#quick-start)
- [Environment variables](#environment-variables)
- [Architecture](#architecture)
- [Security and data minimization](#security-and-data-minimization)
- [n8n workflows](#n8n-workflows)
- [How to run the tests](#how-to-run-the-tests)
- [Running in production](#running-in-production)
- [Planning docs](#planning-docs)

## Quick start

Prerequisites: Node 22+, Docker, a Clerk account, a Convex account, `cloudflared` (or ngrok).

```bash
# 1. App + Convex
npm install
cp .env.example .env.local                 # fill Clerk keys
npx convex dev                             # creates dev deployment, writes NEXT_PUBLIC_CONVEX_URL
npx convex env set CLERK_JWT_ISSUER_DOMAIN https://<your-app>.clerk.accounts.dev
npx convex env set APP_URL http://localhost:3000
npx convex env set APP_TIMEZONE America/Chicago
npx convex env set CONVEX_TO_N8N_SECRET <openssl rand -hex 32>
npx convex env set N8N_TO_CONVEX_SECRET <openssl rand -hex 32>
npm run dev                                # http://localhost:3000

# 2. n8n + Mailpit
cp infra/.env.example infra/.env           # set N8N_ENCRYPTION_KEY, N8N_RUNNERS_AUTH_TOKEN, Postgres password, LENDLOOP_CONVEX_SITE_URL
docker compose -f infra/docker-compose.yml up -d
# n8n: http://localhost:5678   Mailpit (all emails land here): http://localhost:8025

# 3. Let Convex (cloud) reach your local n8n
cloudflared tunnel --url http://localhost:5678
npx convex env set LENDLOOP_N8N_HOOK_URL https://<random>.trycloudflare.com

# 4. In n8n: create credentials, import workflows, publish (see n8n/README.md)

# 5. Make yourself admin, seed demo data
npx convex run admin:setRole '{"email":"you@example.com","role":"admin"}'
npx convex run seed:demo
```

## Environment variables

| Name | Where | Secret | Purpose |
|---|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | `.env.local` | no | Convex client URL |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | `.env.local` | no | Clerk frontend |
| `CLERK_SECRET_KEY` | `.env.local` | **yes** | Clerk server (`src/proxy.ts`) |
| `CLERK_JWT_ISSUER_DOMAIN` | Convex env | no | Validates Clerk JWTs |
| `APP_URL` | Convex env | no | Links in emails |
| `APP_TIMEZONE` | Convex env | no | `America/Chicago`. Defines "today" for loans. WF2 runs at 09:00 in this zone. |
| `LENDLOOP_N8N_HOOK_URL` | Convex env | no | Base URL of n8n (tunnel locally). Distinct from n8n's own `N8N_WEBHOOK_URL`. |
| `CONVEX_TO_N8N_SECRET` | Convex env + n8n credential | **yes** | Signs Convex to n8n calls |
| `N8N_TO_CONVEX_SECRET` | Convex env + n8n credential | **yes** | Verifies n8n to Convex calls |
| `*_SECRET_PREVIOUS` | Convex env | **yes** | Optional, during rotation |
| `N8N_ENCRYPTION_KEY` | `infra/.env` | **yes** | Encrypts n8n credentials |
| `N8N_RUNNERS_AUTH_TOKEN` | `infra/.env` | **yes** | Shared secret between n8n and the task runner |
| `POSTGRES_PASSWORD` | `infra/.env` | **yes** | n8n database |
| `N8N_WEBHOOK_URL` | n8n container (from `N8N_PUBLIC_URL`) | no | n8n's own public webhook base |
| `LENDLOOP_CONVEX_SITE_URL` | `infra/.env` | no | `https://<deployment>.convex.site` |
| `LENDLOOP_APP_URL`, `LENDLOOP_OPS_EMAIL` | `infra/.env` | no | Email links, error alerts |

No secret is ever committed. `.env*` files are gitignored; exported workflows reference credentials by name only (checked by `scripts/check-workflow-secrets.mjs`).

## Architecture

```
Browser (Next.js) ──Clerk JWT──▶ Convex queries/mutations (RBAC enforced)
                                   │ same transaction
                                   ▼
                          notificationOutbox ──scheduled action, HMAC──▶ n8n WF1 ──▶ email
                                                                            │
Convex HTTP /n8n/* ◀──────── HMAC-signed status, reminders, errors ─────────┘
        ▲
        └── n8n WF2 (daily 09:00 America/Chicago): lease overdue loans ▶ email each borrower ▶ write back
            n8n WF3: error handler for WF1/WF2 ▶ ops email + Convex automationErrors
```

Convex owns every rule and record. n8n only delivers messages and runs the schedule. Details, diagrams and the repo layout: [docs/01-architecture.md](docs/01-architecture.md). Data model and loan state machine: [docs/02-data-model.md](docs/02-data-model.md).

## Security and data minimization

**Access control** lives in Convex, not the UI ([docs/03](docs/03-auth-and-rbac.md)):
- Every function goes through `userQuery` / `userMutation` / `adminQuery` / `adminMutation` wrappers. Identity always comes from the Clerk JWT, never from arguments.
- Resource checks (`assertCan`) and a state machine (`assertTransition`) run inside the same transaction as the write.
- Roles live in Convex; admin can only be granted from the CLI. Admin actions are audit logged.
- A test matrix runs every function as anonymous, stranger, owner, borrower and admin.

**Integration security** ([docs/05](docs/05-n8n-integration.md)):
- HMAC-SHA256 over the raw body, one secret per direction, verified on both sides with constant-time compare.
- Signed body carries `aud`, `sentAt` and `requestId`: blocks cross-endpoint replay, stale requests and repeats.
- Idempotency keys everywhere: `eventId` (notifications), `loanId:date` (reminders), `workflowId:executionId` (errors).
- Retries: Convex backoff for outbound delivery, n8n node retries, error workflow, and an Automation tab in the app. Nothing fails silently.

**Data minimization** ([docs/06](docs/06-security-and-privacy.md)):
- Public page returns tool name and category only.
- Other users see first name + last initial and a Trusted Lender badge, never email.
- Pickup is coordinated with an owner-written handoff note instead of sharing phone or email.
- n8n receives the recipient's first name and email, the other party's first name, tool name, dates and a link. No notes, no ids beyond the loan id, no other party's contact.
- The outbox stores references, not payloads; nonces expire after 24 h.

## n8n workflows
| File | Trigger | Does |
|---|---|---|
| `n8n/workflows/wf1-loan-notifications.json` | Webhook | Verify, dedupe, email the right person, report status |
| `n8n/workflows/wf2-overdue-reminders.json` | Daily 09:00 America/Chicago + manual | Lease overdue loans, email borrowers, write back |
| `n8n/workflows/wf3-error-handler.json` | Error Trigger | Ops email + record in Convex |

Setup: [n8n/README.md](n8n/README.md).

## How to run the tests

```bash
pnpm test
pnpm lint
pnpm typecheck
pnpm build
node scripts/check-workflow-secrets.mjs
```

`pnpm test` runs the Vitest suite: the RBAC matrix, the loan state machine, HMAC checks, reminder and outbox idempotency, and exact DTO fields. The workflow check only reads the exported n8n JSON. None of these commands need a Clerk key, a Convex deployment, or an HMAC secret. Manual checks and the demo script are in [docs/09-testing-and-demo.md](docs/09-testing-and-demo.md).

## Running in production
See [docs/10-production-notes.md](docs/10-production-notes.md): n8n queue mode behind HTTPS, transactional email with idempotency keys, secrets manager with rotation, rate limiting, data retention and account deletion, multi-neighborhood tenancy.

## Planning docs
| Doc | |
|---|---|
| [00 Requirements traceability](docs/00-requirements-traceability.md) | Brief line by line, where it's met |
| [01 Architecture](docs/01-architecture.md) | Diagrams, flows, repo layout |
| [02 Data model](docs/02-data-model.md) | Tables, indexes, state machine, invariants, DTOs |
| [03 Auth and RBAC](docs/03-auth-and-rbac.md) | Clerk setup, roles, permission matrix, enforcement |
| [04 Convex functions](docs/04-convex-functions.md) | Every query, mutation, action, HTTP route, cron |
| [05 n8n integration](docs/05-n8n-integration.md) | Signing, payloads, node-by-node workflows |
| [06 Security and privacy](docs/06-security-and-privacy.md) | Threat model, secrets, minimization |
| [07 UI and UX](docs/07-ui-ux-design.md) | Design system, screens, copy, accessibility |
| [08 Action plan](docs/08-action-plan.md) | Phased build with Cursor prompts |
| [09 Testing and demo](docs/09-testing-and-demo.md) | Test suite, manual checks, demo script |
| [10 Production notes](docs/10-production-notes.md) | What changes for real use |
| [11 Decision log](docs/11-decision-log.md) | Why things are the way they are |
| [design/prototype.html](design/prototype.html) | Clickable UI reference |
| [design/preview.html](design/preview.html) | Prototype on phone, iPad and desktop side by side |
| [brand/index.html](brand/index.html) | Logo, colours, type and usage |
