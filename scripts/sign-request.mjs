#!/usr/bin/env node
// Prints a signed curl command for LendLoop's Convex /n8n/* endpoints, for local testing.
// Usage:
//   N8N_TO_CONVEX_SECRET=... CONVEX_SITE_URL=https://x.convex.site node scripts/sign-request.mjs overdue-loans
//   node scripts/sign-request.mjs reminders --key k19def456:2026-12-21 --status sent
//   node scripts/sign-request.mjs reminders --bad-secret      (expect 401)
//   node scripts/sign-request.mjs reminders --stale           (expect 401)
//   node scripts/sign-request.mjs reminders --request-id <id> (repeat to test replay -> duplicate)
import { createHmac, randomUUID } from "node:crypto";

const [, , route, ...rest] = process.argv;
const flag = (name, fallback) => {
  const i = rest.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const next = rest[i + 1];
  return next && !next.startsWith("--") ? next : true;
};

const secret = flag("bad-secret") ? "not-the-real-secret" : process.env.N8N_TO_CONVEX_SECRET;
const site = process.env.CONVEX_SITE_URL;
if (!secret || !site || !route) {
  console.error("Need N8N_TO_CONVEX_SECRET and CONVEX_SITE_URL env vars and a route: overdue-loans | reminders | notification-status | workflow-errors");
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);
const base = {
  v: 1,
  aud: `convex:${route}`,
  requestId: flag("request-id", randomUUID()),
  sentAt: flag("stale") ? Date.now() - 10 * 60 * 1000 : Date.now(),
};
const bodies = {
  "overdue-loans": { asOfDate: flag("date", today), runId: flag("run", "manual-test") },
  reminders: { reminderKey: flag("key", `demo:${today}`), status: flag("status", "sent"), runId: flag("run", "manual-test") },
  "notification-status": { eventId: flag("event", randomUUID()), status: flag("status", "notified"), channel: "email" },
  "workflow-errors": { errorKey: `manual:${Date.now()}`, workflowName: "Manual test", executionId: "0", message: "Test error" },
};
if (!bodies[route]) { console.error(`Unknown route ${route}`); process.exit(1); }

const body = JSON.stringify({ ...base, ...bodies[route] });
const sig = createHmac("sha256", secret).update(body, "utf8").digest("hex");
const q = (s) => `'${s.replace(/'/g, `'\\''`)}'`;

console.log(
  `curl -sS -X POST ${q(`${site}/n8n/${route}`)} \\\n` +
  `  -H 'Content-Type: application/json' \\\n` +
  `  -H ${q(`X-LendLoop-Signature: v1=${sig}`)} \\\n` +
  `  -H ${q(`X-LendLoop-Request-Id: ${base.requestId}`)} \\\n` +
  `  --data-raw ${q(body)}`
);
