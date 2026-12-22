# Production note

What I would change to run LendLoop for real neighborhoods. The demo runs on **development** Clerk and Convex instances with Mailpit as the mail sink, so this list is the gap between that and production.

## 1. What already holds up

- Access control is enforced inside every Convex function, with a test that fails if a function skips the wrappers.
- Convex ↔ n8n traffic is HMAC-signed both ways, with audience, age and replay checks, and idempotent write-backs.
- Notifications use a transactional outbox, so a loan change and its notification commit together.
- Failures are recorded and visible (admin Automation tab, WF3 alerts).

## 2. Environments and identity

| Area | Change |
|---|---|
| Convex | Create a **production deployment** and deploy with a deploy key held only in CI. Keep dev and prod secrets different. Never run `OUTBOX_FAST_RETRY` in prod |
| Clerk | Use a **production instance** on a custom domain (`pk_live_`/`sk_live_`), set up Google OAuth with our own credentials, enable email verification and bot protection, and update `CLERK_JWT_ISSUER_DOMAIN` in Convex |
| Admin | Keep role changes CLI-only. Add a second admin so one lost account is not an outage. Require MFA on admin accounts in Clerk |
| Seed and demo data | None in production. Test accounts and demo loans are deleted before launch |

## 3. Secrets

- Move signing secrets and n8n's encryption key into a secrets manager (AWS Secrets Manager, or Doppler/1Password on a smaller setup). Inject them at deploy time. Nothing sits in a `.env` on a server.
- **Rotate every 90 days, and immediately after any suspected exposure.**
  - n8n → Convex: set `N8N_TO_CONVEX_SECRET_PREVIOUS` to the old value, set `N8N_TO_CONVEX_SECRET` to the new one, update the n8n credential, wait a day, remove `_PREVIOUS`. No downtime, because Convex accepts both.
  - Convex → n8n: update the n8n credential and the Convex variable back to back. A request that fails in that window is retried by the outbox with the new key.
  - `N8N_ENCRYPTION_KEY` cannot be changed in place (stored credentials become unreadable). Rotating it means re-creating the credentials.
- Add secret scanning (gitleaks) to CI and enable GitHub push protection.
- Reduce `$env` exposure: set `N8N_BLOCK_ENV_ACCESS_IN_NODE=true` and pass the three non-secret URLs as workflow-level static data or credentials instead.

## 4. n8n

| Concern | Production setup |
|---|---|
| Availability | Queue mode (main + workers + Redis) behind HTTPS, with Postgres backups. The outbox already tolerates n8n being down, so a single instance is acceptable at small scale, but the webhook must have a stable URL (not a quick tunnel) |
| Exposure | Only `/webhook/lendloop/*` is public. The editor and API sit behind a VPN or an allow-list, with sign-ups disabled, a strong owner password and 2FA. Postgres and the task runner are never published |
| Execution data | `EXECUTIONS_DATA_SAVE_ON_SUCCESS=none` and a short retention for failures. Execution data holds recipient emails, so it is kept only as long as debugging needs |
| Versioning | Workflows live in this repo as JSON and are imported by CI. Edits in the editor are exported back through a pull request |
| Error workflow | Set by name at deploy time, so no instance-specific id is left in the files |
| Email | Replace Mailpit with a transactional provider (SES, Postmark or Resend). Send the `eventId` as the provider's idempotency key so a retry can never send twice. Configure SPF, DKIM and DMARC on the sending domain, handle bounces and add an unsubscribe link for reminders |

## 5. Convex and application

- **Rate limiting.** Add per-user limits on `loans.request` and `tools.create` (a counter table or the Convex rate-limiter component), and a request budget on the public `tools.listPublic` query. Put the HTTP routes behind a WAF rule that only allows n8n's egress IP range where possible.
- **Caps.** Keep the existing caps (50 active listings, 14-day loans, 280-character notes) and add a cap on open requests per borrower.
- **Pagination.** Lists currently use bounded `take` limits. At scale, move to cursor pagination for Browse and History.
- **Search.** The tools table already has a search index on name, so full-text search needs no new service.
- **Tenancy.** Add a `neighborhoodId` to users, tools and loans, with an index on every query path, so each neighborhood is a separate board. Access checks gain one clause: same neighborhood.
- **Trust.** "Trusted Lender" is a manual admin flag today. Later it can be computed from returned-on-time loans.
- **Payments and deposits.** Out of scope. If added, use a payment provider's hosted flow, so card data never touches this app.

## 6. Observability

- **Errors:** Sentry for the Next.js app and for Convex function failures (log drains). WF3 already covers n8n.
- **Metrics and alerts:** outbox rows by status, oldest `pending` age, reminder `unknown` count, WF1 and WF2 failure counts. Page when the oldest pending notification is older than 15 minutes or any reminder is `unknown`.
- **Logs:** Convex log streaming to Datadog or an S3 bucket. On AWS, CloudTrail and CloudWatch cover the infrastructure side (the n8n host, secrets access, S3).
- **Uptime:** a monitor on `GET /health` (Convex) and on the n8n webhook (an unsigned `POST` should return `401`, which proves the workflow is published).
- **Audit log:** the `auditLog` table records admin and system actions. Keep it for at least a year and export it on a schedule.

## 7. Data protection and retention

| Data | Policy |
|---|---|
| Account email and name | Needed to run the service. Deleted when the user deletes their account |
| Loans, tools | Kept while the account exists. After deletion, loans are anonymized (names replaced with "Former neighbor") so the other party's history stays correct |
| Webhook nonces | Deleted after 24 hours (already automated) |
| n8n execution data | Pruned in days, not months |
| Audit log | One year or more, no personal content beyond ids |

To build before launch: self-service account deletion and data export, which also removes the Clerk user, a privacy policy, and a cookie notice if analytics are added. Emails carry only first names and the tool name, which keeps what leaves the system small.

## 8. Delivery

- CI already runs lint, typecheck, tests, build and the workflow secret check. Add: dependency audit, gitleaks, and a Playwright smoke test of the demo path.
- Deploy: protected `main`, preview deployments with their own Convex preview deployment, and Convex schema changes released with the app in one pipeline step.
- Backups: Convex managed backups on, a periodic export to storage we control, and a tested restore.

## 9. Cost shape

Convex, Clerk and a transactional email provider are usage-priced and stay small at neighborhood scale. The fixed costs are the n8n host and its Postgres. A single small VM is enough until queue mode is needed.

## 10. Launch checklist

- [ ] Production Convex deployment and Clerk instance created, domains and OAuth set
- [ ] All secrets generated fresh for production, stored in a secrets manager
- [ ] `OUTBOX_FAST_RETRY` unset, n8n execution data set to prune
- [ ] n8n editor not public, webhook public over HTTPS, WF1 to WF3 published, error workflow set
- [ ] Real mail provider with SPF, DKIM, DMARC and idempotency key
- [ ] Rate limits and WAF in place
- [ ] Sentry, uptime checks and outbox alerts live
- [ ] Account deletion and data export built and tested
- [ ] Backup restore tested
- [ ] gitleaks clean, secret scanning and push protection on
