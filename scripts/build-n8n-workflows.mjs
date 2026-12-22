#!/usr/bin/env node
// Builds the three LendLoop workflow JSON files. Secrets stay in n8n credentials.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const INBOUND = { id: "OBpbpWXeaJu24Ejv", name: "LendLoop Inbound HMAC" };
const OUTBOUND = { id: "i6erKn8ajwXWs9jU", name: "LendLoop Outbound HMAC" };
const SMTP = { id: "H784JS89SxiePn0w", name: "LendLoop SMTP (Mailpit)" };
const FROM = "LendLoop <mail@lendloop.example.com>";

const pos = (x, y) => [x, y];

function node(id, name, type, typeVersion, parameters, extra = {}) {
  return {
    id,
    name,
    type,
    typeVersion,
    position: extra.position ?? pos(0, 0),
    parameters,
    ...("credentials" in extra ? { credentials: extra.credentials } : {}),
    ...("retryOnFail" in extra ? { retryOnFail: extra.retryOnFail } : {}),
    ...("maxTries" in extra ? { maxTries: extra.maxTries } : {}),
    ...("waitBetweenTries" in extra
      ? { waitBetweenTries: extra.waitBetweenTries }
      : {}),
    ...("onError" in extra ? { onError: extra.onError } : {}),
    ...("webhookId" in extra ? { webhookId: extra.webhookId } : {}),
  };
}

function link(connections, from, to, output = 0, input = 0) {
  connections[from] ??= { main: [] };
  while (connections[from].main.length <= output) connections[from].main.push([]);
  connections[from].main[output].push({ node: to, type: "main", index: input });
}

function cryptoNode(id, name, position, { binary, value, property, credential }) {
  const parameters = {
    action: "hmac",
    type: "SHA256",
    binaryData: binary,
    dataPropertyName: property,
    encoding: "hex",
  };
  if (binary) parameters.binaryPropertyName = "data";
  else parameters.value = value;
  return node(
    id,
    name,
    "n8n-nodes-base.crypto",
    2,
    parameters,
    { position, credentials: { crypto: credential } },
  );
}

function httpNode(id, name, position, pathExpr, tries, wait) {
  return node(
    id,
    name,
    "n8n-nodes-base.httpRequest",
    4.2,
    {
      method: "POST",
      url: `={{ $env.LENDLOOP_CONVEX_SITE_URL }}${pathExpr}`,
      sendHeaders: true,
      headerParameters: {
        parameters: [
          { name: "Content-Type", value: "application/json" },
          {
            name: "X-LendLoop-Signature",
            value: "=v1={{ $json.sig }}",
          },
          {
            name: "X-LendLoop-Request-Id",
            value: "={{ $json.requestId }}",
          },
        ],
      },
      sendBody: true,
      contentType: "raw",
      rawContentType: "application/json",
      body: "={{ $json.bodyString }}",
      options: { timeout: 10000 },
    },
    {
      position,
      retryOnFail: true,
      maxTries: tries,
      waitBetweenTries: wait,
    },
  );
}

function emailNode(id, name, position, { to, subject, text, html, tries, wait }) {
  return node(
    id,
    name,
    "n8n-nodes-base.emailSend",
    2.1,
    {
      fromEmail: FROM,
      toEmail: to,
      subject,
      emailFormat: "both",
      text,
      html,
      options: {},
    },
    {
      position,
      credentials: { smtp: SMTP },
      retryOnFail: true,
      maxTries: tries,
      waitBetweenTries: wait,
      onError: "continueErrorOutput",
    },
  );
}

const helpers = `
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}
function prettyDate(iso) {
  const [year, month, day] = String(iso).split("-").map(Number);
  if (!year || !month || !day) return String(iso ?? "");
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
function stripEmails(value) {
  return String(value ?? "")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g, "[email]")
    .slice(0, 500);
}
`.trim();

const verifyCode = `
const crypto = require("crypto");
const webhook = $("Receive loan event").first();
const signed = $input.first();
const header = webhook.json.headers?.["x-lendloop-signature"]
  ?? webhook.json.headers?.["X-LendLoop-Signature"]
  ?? "";
const provided = String(header).startsWith("v1=")
  ? String(header).slice(3).trim().toLowerCase()
  : "";
const expected = String(signed.json.expectedSig ?? "").trim().toLowerCase();
let valid = false;
let reason = "invalid signature";
try {
  const left = Buffer.from(provided, "utf8");
  const right = Buffer.from(expected, "utf8");
  valid = left.length > 0 && left.length === right.length && crypto.timingSafeEqual(left, right);
} catch {
  valid = false;
}
let event = null;
if (valid) {
  const raw = Buffer.from(webhook.binary.data.data, "base64").toString("utf8");
  event = JSON.parse(raw);
  const skew = Math.abs(Date.now() - Number(event.sentAt));
  if (event.aud !== "n8n:loan-events") {
    valid = false;
    reason = "wrong audience";
    event = null;
  } else if (!Number.isFinite(Number(event.sentAt)) || skew > 300000) {
    valid = false;
    reason = "stale timestamp";
    event = null;
  } else if (typeof event.eventId !== "string" || event.eventId.length === 0) {
    valid = false;
    reason = "missing event";
    event = null;
  }
}
return [{ json: { valid, reason: valid ? null : reason, event } }];
`.trim();

const emailCode = `
${helpers}
const event = $("Verify signature").first().json.event;
const who = escapeHtml(event.otherParty.firstName);
const tool = escapeHtml(event.tool.name);
const recipient = escapeHtml(event.recipient.firstName);
const start = prettyDate(event.loan.startDate);
const end = prettyDate(event.loan.endDate);
const link = escapeHtml(event.links.loan);
const note = escapeHtml(event.extra?.handoffNote || "Open LendLoop for pickup details.");
const copy = {
  "loan.requested": {
    subject: \`\${event.otherParty.firstName} wants to borrow your \${event.tool.name}\`,
    text: \`Hi \${event.recipient.firstName},\\n\\n\${event.otherParty.firstName} would like to borrow your \${event.tool.name} from \${start} to \${end}.\\nThey may have left a note. Open LendLoop to read it and approve or decline: \${event.links.loan}\\n\`,
    html: \`<p>Hi \${recipient},</p><p>\${who} would like to borrow your \${tool} from \${start} to \${end}.</p><p>They may have left a note. Open LendLoop to read it and approve or decline: <a href="\${link}">\${link}</a></p>\`,
  },
  "loan.approved": {
    subject: \`\${event.otherParty.firstName} approved your request for the \${event.tool.name}\`,
    text: \`Hi \${event.recipient.firstName},\\n\\nGood news: you can borrow the \${event.tool.name} from \${start} to \${end}.\\nPickup details from \${event.otherParty.firstName}: \${event.extra?.handoffNote || "Open LendLoop for pickup details."}\\nLoan details: \${event.links.loan}\\n\`,
    html: \`<p>Hi \${recipient},</p><p>Good news: you can borrow the \${tool} from \${start} to \${end}.</p><p>Pickup details from \${who}: \${note}</p><p>Loan details: <a href="\${link}">\${link}</a></p>\`,
  },
  "loan.declined": {
    subject: \`Your request for the \${event.tool.name} wasn't approved\`,
    text: \`Hi \${event.recipient.firstName},\\n\\n\${event.otherParty.firstName} can't lend the \${event.tool.name} for those dates. Open LendLoop to see if they left a reason or to find something similar: \${event.links.loan}\\n\`,
    html: \`<p>Hi \${recipient},</p><p>\${who} can't lend the \${tool} for those dates. Open LendLoop to see if they left a reason or to find something similar: <a href="\${link}">\${link}</a></p>\`,
  },
  "loan.cancelled": {
    subject: \`A request for the \${event.tool.name} was cancelled\`,
    text: \`Hi \${event.recipient.firstName},\\n\\nThe request for the \${event.tool.name} (\${start} to \${end}) was cancelled. Nothing else to do. \${event.links.loan}\\n\`,
    html: \`<p>Hi \${recipient},</p><p>The request for the \${tool} (\${start} to \${end}) was cancelled. Nothing else to do. <a href="\${link}">\${link}</a></p>\`,
  },
  "loan.returned": {
    subject: \`\${event.otherParty.firstName} confirmed the \${event.tool.name} is back\`,
    text: \`Hi \${event.recipient.firstName},\\n\\nThanks for returning the \${event.tool.name}. This loan is now closed. \${event.links.loan}\\n\`,
    html: \`<p>Hi \${recipient},</p><p>Thanks for returning the \${tool}. This loan is now closed. <a href="\${link}">\${link}</a></p>\`,
  },
};
const chosen = copy[event.eventType];
if (!chosen) throw new Error("Unknown loan event");
return [{ json: { to: event.recipient.email, ...chosen, eventId: event.eventId } }];
`.trim();

function statusCode(status) {
  return `
const crypto = require("crypto");
const event = $("Verify signature").first().json.event;
const raw = ${status === "failed" ? '$input.first().json.error?.message || $input.first().json.message || "email failed"' : "undefined"};
const message = raw
  ? String(raw).replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g, "[email]").slice(0, 300)
  : undefined;
const body = {
  v: 1,
  aud: "convex:notification-status",
  requestId: crypto.randomUUID(),
  sentAt: Date.now(),
  eventId: event.eventId,
  status: "${status}",
  channel: "email",
};
if (message) body.error = message;
return [{ json: { bodyString: JSON.stringify(body), requestId: body.requestId, status: body.status } }];
`.trim();
}

function tableRef() {
  return { __rl: true, mode: "name", value: "processed_events" };
}

function wf1() {
  const connections = {};
  const nodes = [
    node("wf1-webhook", "Receive loan event", "n8n-nodes-base.webhook", 2, {
      httpMethod: "POST",
      path: "lendloop/loan-events",
      responseMode: "responseNode",
      options: { rawBody: true },
    }, { position: pos(0, 0), webhookId: "lendloop-loan-events" }),
    cryptoNode("wf1-hmac-in", "Sign the raw body", pos(240, 0), {
      binary: true,
      property: "expectedSig",
      credential: INBOUND,
    }),
    node("wf1-verify", "Verify signature", "n8n-nodes-base.code", 2, {
      jsCode: verifyCode,
    }, { position: pos(480, 0) }),
    node("wf1-if-valid", "Signature is valid", "n8n-nodes-base.if", 2.2, {
      conditions: {
        options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
        conditions: [{
          id: "valid",
          leftValue: "={{ $json.valid }}",
          rightValue: true,
          operator: { type: "boolean", operation: "equals" },
        }],
        combinator: "and",
      },
    }, { position: pos(720, 0) }),
    node("wf1-reject", "Reject the signature", "n8n-nodes-base.respondToWebhook", 1.1, {
      respondWith: "json",
      responseBody: '={{ JSON.stringify({ error: "invalid signature" }) }}',
      options: { responseCode: 401 },
    }, { position: pos(980, 180) }),
    node("wf1-new", "Event is new", "n8n-nodes-base.dataTable", 1.1, {
      resource: "row",
      operation: "rowNotExists",
      dataTableId: tableRef(),
      matchType: "allConditions",
      filters: {
        conditions: [{ keyName: "eventId", keyValue: "={{ $json.event.eventId }}" }],
      },
    }, { position: pos(980, -40) }),
    node("wf1-seen", "Event was already seen", "n8n-nodes-base.dataTable", 1.1, {
      resource: "row",
      operation: "rowExists",
      dataTableId: tableRef(),
      matchType: "allConditions",
      filters: {
        conditions: [{ keyName: "eventId", keyValue: "={{ $json.event.eventId }}" }],
      },
    }, { position: pos(980, 80) }),
    node("wf1-duplicate", "Mark the replay", "n8n-nodes-base.respondToWebhook", 1.1, {
      respondWith: "json",
      responseBody: '={{ JSON.stringify({ status: "duplicate" }) }}',
      options: { responseCode: 200 },
    }, { position: pos(1220, 180) }),
    node("wf1-insert", "Record the event", "n8n-nodes-base.dataTable", 1.1, {
      resource: "row",
      operation: "insert",
      dataTableId: tableRef(),
      columns: {
        mappingMode: "defineBelow",
        value: {
          eventId: "={{ $json.event.eventId }}",
          eventType: "={{ $json.event.eventType }}",
          receivedAt: "={{ $now.toISO() }}",
        },
      },
    }, { position: pos(1220, -40) }),
    node("wf1-accept", "Accept the event", "n8n-nodes-base.respondToWebhook", 1.1, {
      respondWith: "json",
      responseBody: '={{ JSON.stringify({ status: "accepted" }) }}',
      options: { responseCode: 202 },
    }, { position: pos(1460, -40) }),
    node("wf1-email-copy", "Write the email", "n8n-nodes-base.code", 2, {
      jsCode: emailCode,
    }, { position: pos(1700, -40) }),
    emailNode("wf1-send", "Send the email", pos(1940, -40), {
      to: "={{ $json.to }}",
      subject: "={{ $json.subject }}",
      text: "={{ $json.text }}",
      html: "={{ $json.html }}",
      tries: 3,
      wait: 5000,
    }),
    node("wf1-status-ok", "Record a sent email", "n8n-nodes-base.code", 2, {
      jsCode: statusCode("notified"),
    }, { position: pos(2180, -120) }),
    node("wf1-status-fail", "Record a failed email", "n8n-nodes-base.code", 2, {
      jsCode: statusCode("failed"),
    }, { position: pos(2180, 80) }),
    cryptoNode("wf1-hmac-ok", "Sign the sent callback", pos(2420, -120), {
      binary: false,
      value: "={{ $json.bodyString }}",
      property: "sig",
      credential: OUTBOUND,
    }),
    cryptoNode("wf1-hmac-fail", "Sign the failed callback", pos(2420, 80), {
      binary: false,
      value: "={{ $json.bodyString }}",
      property: "sig",
      credential: OUTBOUND,
    }),
    httpNode("wf1-http-ok", "Send the sent status", pos(2660, -120), "/n8n/notification-status", 5, 3000),
    httpNode("wf1-http-fail", "Send the failed status", pos(2660, 80), "/n8n/notification-status", 5, 3000),
    node("wf1-stop", "Stop after a failed email", "n8n-nodes-base.stopAndError", 1, {
      errorMessage: "The loan email failed after the status callback",
    }, { position: pos(2900, 80) }),
  ];
  link(connections, "Receive loan event", "Sign the raw body");
  link(connections, "Sign the raw body", "Verify signature");
  link(connections, "Verify signature", "Signature is valid");
  link(connections, "Signature is valid", "Event is new", 0);
  link(connections, "Signature is valid", "Event was already seen", 0);
  link(connections, "Signature is valid", "Reject the signature", 1);
  link(connections, "Event is new", "Record the event");
  link(connections, "Event was already seen", "Mark the replay");
  link(connections, "Record the event", "Accept the event");
  link(connections, "Accept the event", "Write the email");
  link(connections, "Write the email", "Send the email");
  link(connections, "Send the email", "Record a sent email", 0);
  link(connections, "Send the email", "Record a failed email", 1);
  link(connections, "Record a sent email", "Sign the sent callback");
  link(connections, "Record a failed email", "Sign the failed callback");
  link(connections, "Sign the sent callback", "Send the sent status");
  link(connections, "Sign the failed callback", "Send the failed status");
  link(connections, "Send the failed status", "Stop after a failed email");
  return workflow("LendLoop WF1 Loan notifications", nodes, connections, true);
}

const leaseCode = `
const crypto = require("crypto");
const parts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).formatToParts(new Date());
const get = (type) => parts.find((part) => part.type === type).value;
const body = {
  v: 1,
  aud: "convex:overdue-loans",
  requestId: crypto.randomUUID(),
  sentAt: Date.now(),
  asOfDate: \`\${get("year")}-\${get("month")}-\${get("day")}\`,
  runId: String($execution.id),
};
return [{ json: { bodyString: JSON.stringify(body), requestId: body.requestId } }];
`.trim();

const reminderCopy = `
${helpers}
const item = $json;
const due = prettyDate(item.dueDate);
const days = Number(item.daysOverdue);
const dayWord = days === 1 ? "day" : "days";
const subject = \`Reminder: the \${item.tool.name} was due back on \${due}\`;
const text = \`Hi \${item.borrower.firstName},\\n\\nThe \${item.tool.name} was due back on \${due} (\${days} \${dayWord} ago). Please return it to its owner, or open LendLoop if you need to sort something out: \${item.links.loan}\\n\`;
const html = \`<p>Hi \${escapeHtml(item.borrower.firstName)},</p><p>The \${escapeHtml(item.tool.name)} was due back on \${due} (\${days} \${dayWord} ago). Please return it to its owner, or open LendLoop if you need to sort something out: <a href="\${escapeHtml(item.links.loan)}">\${escapeHtml(item.links.loan)}</a></p>\`;
return [{ json: { ...item, to: item.borrower.email, subject, text, html } }];
`.trim();

const reminderStatus = `
const crypto = require("crypto");
const source = $("Write the reminder").item.json;
const failed = Boolean($input.first().json.error);
const message = failed
  ? String($input.first().json.error?.message || $input.first().json.message || "reminder email failed")
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g, "[email]")
      .slice(0, 300)
  : undefined;
const body = {
  v: 1,
  aud: "convex:reminders",
  requestId: crypto.randomUUID(),
  sentAt: Date.now(),
  reminderKey: source.reminderKey,
  status: message ? "failed" : "sent",
  runId: String($execution.id),
};
if (message) body.error = message;
return [{ json: { bodyString: JSON.stringify(body), requestId: body.requestId, failed: Boolean(message) } }];
`.trim();

const summarize = `
function rows(name) {
  try { return $(name).all(); } catch { return []; }
}
const signed = rows("Sign the sent reminder").concat(rows("Sign the failed reminder"));
const failed = signed.filter((item) => {
  try { return JSON.parse(item.json.bodyString).status === "failed"; } catch { return false; }
}).length;
return [{ json: { sent: signed.length - failed, failed } }];
`.trim();

function wf2() {
  const connections = {};
  const nodes = [
    node("wf2-schedule", "Every day at 09:00", "n8n-nodes-base.scheduleTrigger", 1.2, {
      rule: { interval: [{ field: "days", daysInterval: 1, triggerAtHour: 9, triggerAtMinute: 0 }] },
    }, { position: pos(0, -80) }),
    node("wf2-manual", "Run reminders now", "n8n-nodes-base.manualTrigger", 1, {}, {
      position: pos(0, 80),
    }),
    node("wf2-lease", "Build the overdue request", "n8n-nodes-base.code", 2, {
      jsCode: leaseCode,
    }, { position: pos(240, 0) }),
    cryptoNode("wf2-hmac-lease", "Sign the overdue request", pos(480, 0), {
      binary: false,
      value: "={{ $json.bodyString }}",
      property: "sig",
      credential: OUTBOUND,
    }),
    httpNode("wf2-lease-http", "Ask Convex for overdue loans", pos(720, 0), "/n8n/overdue-loans", 3, 10000),
    node("wf2-empty", "Nothing is overdue", "n8n-nodes-base.if", 2.2, {
      conditions: {
        options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 },
        conditions: [{
          id: "empty",
          leftValue: "={{ $json.items.length }}",
          rightValue: 0,
          operator: { type: "number", operation: "equals" },
        }],
        combinator: "and",
      },
    }, { position: pos(960, 0) }),
    node("wf2-noop", "Nothing overdue today", "n8n-nodes-base.noOp", 1, {}, {
      position: pos(1200, 120),
    }),
    node("wf2-split", "Take each reminder", "n8n-nodes-base.splitOut", 1, {
      fieldToSplitOut: "items",
    }, { position: pos(1200, -80) }),
    node("wf2-loop", "Remind in batches of 10", "n8n-nodes-base.splitInBatches", 3, {
      batchSize: 10,
    }, { position: pos(1440, -80) }),
    node("wf2-copy", "Write the reminder", "n8n-nodes-base.code", 2, {
      jsCode: reminderCopy,
    }, { position: pos(1680, -80) }),
    emailNode("wf2-send", "Send the reminder", pos(1920, -80), {
      to: "={{ $json.to }}",
      subject: "={{ $json.subject }}",
      text: "={{ $json.text }}",
      html: "={{ $json.html }}",
      tries: 3,
      wait: 5000,
    }),
    node("wf2-result-ok", "Record a sent reminder", "n8n-nodes-base.code", 2, {
      jsCode: reminderStatus,
    }, { position: pos(2160, -160) }),
    node("wf2-result-fail", "Record a failed reminder", "n8n-nodes-base.code", 2, {
      jsCode: reminderStatus,
    }, { position: pos(2160, 0) }),
    cryptoNode("wf2-hmac-ok", "Sign the sent reminder", pos(2400, -160), {
      binary: false,
      value: "={{ $json.bodyString }}",
      property: "sig",
      credential: OUTBOUND,
    }),
    cryptoNode("wf2-hmac-fail", "Sign the failed reminder", pos(2400, 0), {
      binary: false,
      value: "={{ $json.bodyString }}",
      property: "sig",
      credential: OUTBOUND,
    }),
    httpNode("wf2-http-ok", "Send the sent reminder result", pos(2640, -160), "/n8n/reminders", 5, 3000),
    httpNode("wf2-http-fail", "Send the failed reminder result", pos(2640, 0), "/n8n/reminders", 5, 3000),
    node("wf2-summary", "Count reminder results", "n8n-nodes-base.code", 2, {
      jsCode: summarize,
    }, { position: pos(1680, 160) }),
    node("wf2-any-fail", "Any reminder failed", "n8n-nodes-base.if", 2.2, {
      conditions: {
        options: { caseSensitive: true, leftValue: "", typeValidation: "loose", version: 2 },
        conditions: [{
          id: "failed",
          leftValue: "={{ $json.failed }}",
          rightValue: 0,
          operator: { type: "number", operation: "gt" },
        }],
        combinator: "and",
      },
    }, { position: pos(1920, 160) }),
    node("wf2-stop", "Stop because reminders failed", "n8n-nodes-base.stopAndError", 1, {
      errorMessage: '={{ $json.failed + " of " + ($json.sent + $json.failed) + " reminders failed" }}',
    }, { position: pos(2160, 240) }),
  ];
  link(connections, "Every day at 09:00", "Build the overdue request");
  link(connections, "Run reminders now", "Build the overdue request");
  link(connections, "Build the overdue request", "Sign the overdue request");
  link(connections, "Sign the overdue request", "Ask Convex for overdue loans");
  link(connections, "Ask Convex for overdue loans", "Nothing is overdue");
  link(connections, "Nothing is overdue", "Take each reminder", 1);
  link(connections, "Nothing is overdue", "Nothing overdue today", 0);
  link(connections, "Take each reminder", "Remind in batches of 10");
  link(connections, "Remind in batches of 10", "Count reminder results", 0);
  link(connections, "Remind in batches of 10", "Write the reminder", 1);
  link(connections, "Write the reminder", "Send the reminder");
  link(connections, "Send the reminder", "Record a sent reminder", 0);
  link(connections, "Send the reminder", "Record a failed reminder", 1);
  link(connections, "Record a sent reminder", "Sign the sent reminder");
  link(connections, "Record a failed reminder", "Sign the failed reminder");
  link(connections, "Sign the sent reminder", "Send the sent reminder result");
  link(connections, "Sign the failed reminder", "Send the failed reminder result");
  link(connections, "Send the sent reminder result", "Remind in batches of 10");
  link(connections, "Send the failed reminder result", "Remind in batches of 10");
  link(connections, "Count reminder results", "Any reminder failed");
  link(connections, "Any reminder failed", "Stop because reminders failed", 0);
  return workflow("LendLoop WF2 Overdue reminders", nodes, connections, true);
}

const wf3Code = `
const crypto = require("crypto");
const item = $input.first().json;
const workflowName = item.workflow?.name || "Unknown workflow";
const workflowId = item.workflow?.id || "unknown";
const executionId = String(item.execution?.id ?? "0");
const nodeName = item.execution?.lastNodeExecuted || "unknown";
const raw = item.execution?.error?.message || "Workflow failed";
const message = String(raw)
  .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g, "[email]")
  .slice(0, 500);
const executionUrl = item.execution?.url || "";
const errorKey = workflowId + ":" + executionId;
const body = {
  v: 1,
  aud: "convex:workflow-errors",
  requestId: crypto.randomUUID(),
  sentAt: Date.now(),
  errorKey,
  workflowName,
  executionId,
  nodeName,
  message,
  executionUrl,
};
return [{
  json: {
    workflowName,
    executionId,
    nodeName,
    message,
    executionUrl,
    bodyString: JSON.stringify(body),
    requestId: body.requestId,
  },
}];
`.trim();

function wf3() {
  const connections = {};
  const nodes = [
    node("wf3-trigger", "A workflow failed", "n8n-nodes-base.errorTrigger", 1, {}, {
      position: pos(0, 0),
    }),
    node("wf3-normalize", "Describe the failure", "n8n-nodes-base.code", 2, {
      jsCode: wf3Code,
    }, { position: pos(240, 0) }),
    emailNode("wf3-email", "Email the ops alert", pos(480, -80), {
      to: "={{ $env.LENDLOOP_OPS_EMAIL }}",
      subject: '={{ "[LendLoop] " + $json.workflowName + " failed at " + $json.nodeName }}',
      text: '={{ "Execution " + $json.executionId + ": " + $json.message + "\\n" + $json.executionUrl }}',
      html: '={{ "<p>Execution " + $json.executionId + ": " + $json.message + "</p><p>" + $json.executionUrl + "</p>" }}',
      tries: 2,
      wait: 5000,
    }),
    cryptoNode("wf3-hmac", "Sign the error report", pos(480, 120), {
      binary: false,
      value: "={{ $json.bodyString }}",
      property: "sig",
      credential: OUTBOUND,
    }),
    httpNode("wf3-http", "Send the error report", pos(720, 120), "/n8n/workflow-errors", 5, 3000),
  ];
  link(connections, "A workflow failed", "Describe the failure");
  link(connections, "Describe the failure", "Email the ops alert");
  link(connections, "Describe the failure", "Sign the error report");
  link(connections, "Sign the error report", "Send the error report");
  return workflow("LendLoop WF3 Error handler", nodes, connections, false);
}

function workflow(name, nodes, connections, withErrorWorkflow) {
  return {
    name,
    nodes,
    connections,
    settings: {
      executionOrder: "v1",
      timezone: "America/Chicago",
      callerPolicy: "workflowsFromSameOwner",
      saveDataErrorExecution: "all",
      saveDataSuccessExecution: "all",
      ...(withErrorWorkflow ? { errorWorkflow: "z2iTW4eLBfpThUt1" } : {}),
    },
    pinData: {},
  };
}

const dir = join(process.cwd(), "n8n", "workflows");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "wf3-error-handler.json"), JSON.stringify(wf3(), null, 2) + "\n");
writeFileSync(join(dir, "wf1-loan-notifications.json"), JSON.stringify(wf1(), null, 2) + "\n");
writeFileSync(join(dir, "wf2-overdue-reminders.json"), JSON.stringify(wf2(), null, 2) + "\n");
console.log("wrote 3 workflows");
