# n8n setup

Spec for all three workflows: [docs/05-n8n-integration.md](../docs/05-n8n-integration.md). This page is the click-by-click setup.

## 1. Start the stack
```bash
cp infra/.env.example infra/.env     # fill N8N_ENCRYPTION_KEY, POSTGRES_PASSWORD, LENDLOOP_CONVEX_SITE_URL
docker compose -f infra/docker-compose.yml up -d
```
Open http://localhost:5678 and create the owner account.

Compose sets `APP_TIMEZONE`, `GENERIC_TIMEZONE`, and `TZ` to `America/Chicago`, matching Convex. WF2's schedule is 09:00 in that zone.

Mailpit catches every email. SMTP is only on the compose network (`mailpit:1025`). The web UI is bound to `127.0.0.1:8025`:
- Local: http://127.0.0.1:8025
- Dedicated server (`n8n.mhuzaifa.com`): `ssh -L 8025:127.0.0.1:8025 lenaar-digital`, then http://127.0.0.1:8025

## 2. Credentials (Settings > Credentials > Add)
| Name (exactly) | Type | Value |
|---|---|---|
| `LendLoop Inbound HMAC` | Crypto | secret = Convex `CONVEX_TO_N8N_SECRET` |
| `LendLoop Outbound HMAC` | Crypto | secret = Convex `N8N_TO_CONVEX_SECRET` |
| `LendLoop SMTP (Mailpit)` | SMTP | host `mailpit`, port `1025`, user/password empty, SSL/TLS off |

The workflow JSON files reference these by name. Their values never leave n8n's encrypted store.

## 3. Data table
Overview > Data tables > Create `processed_events` with columns `eventId` (string), `eventType` (string), `receivedAt` (date).

## 4. Import workflows
Workflows > Import from file, in this order (WF3 first so the others can point at it):
1. `workflows/wf3-error-handler.json`
2. `workflows/wf1-loan-notifications.json`
3. `workflows/wf2-overdue-reminders.json`

In WF1 and WF2: Settings > Error workflow = "LendLoop WF3 Error handler". Reattach credentials if n8n asks. Publish all three.

## 5. Expose the webhook to Convex
```bash
cloudflared tunnel --url http://localhost:5678
npx convex env set LENDLOOP_N8N_HOOK_URL https://<random>.trycloudflare.com
```
Also set `N8N_PUBLIC_URL` in `infra/.env` to the same URL (with trailing slash) and `docker compose ... up -d` again so n8n displays correct webhook URLs.

## 6. Smoke test
- Request a tool in the app: an email appears at http://127.0.0.1:8025 within seconds, and the loan page shows "notified by email".
- WF2 > Execute workflow (manual trigger) with a seeded overdue loan: reminder email + "Reminder sent" on the loan. Execute again: "Nothing overdue today".
- Negative: `node scripts/sign-request.mjs --bad-secret reminders` returns 401.

## 7. Exporting after changes
Workflow menu > Download, save over the file in `workflows/`, then:
```bash
node scripts/check-workflow-secrets.mjs
```

## Files
```
workflows/   exported JSON (added during Phase 7 of the action plan)
contracts/   example payloads for every call, used in docs and tests
```
