#!/usr/bin/env node
// Tiny local stand-in for WF1. Verifies Convex's outbound HMAC and answers 202.
// Usage:
//   CONVEX_TO_N8N_SECRET=... node scripts/mock-n8n.mjs
//   MOCK_N8N_STATUS=500 CONVEX_TO_N8N_SECRET=... node scripts/mock-n8n.mjs
import { createHmac, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const port = Number(process.env.MOCK_N8N_PORT || 5688);
const secret = process.env.CONVEX_TO_N8N_SECRET;
const forcedStatus = Number(process.env.MOCK_N8N_STATUS || 202);

if (!secret) {
  console.error("Need CONVEX_TO_N8N_SECRET");
  process.exit(1);
}

function verify(rawBody, header) {
  if (!header || !header.startsWith("v1=")) {
    return false;
  }
  const provided = header.slice(3).trim().toLowerCase();
  const expected = createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  const left = Buffer.from(provided, "utf8");
  const right = Buffer.from(expected, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

const server = createServer((req, res) => {
  if (req.method !== "POST" || req.url !== "/webhook/lendloop/loan-events") {
    res.writeHead(404);
    res.end();
    return;
  }

  const chunks = [];
  req.on("data", (chunk) => {
    chunks.push(chunk);
  });
  req.on("end", () => {
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const signature = req.headers["x-lendloop-signature"];
    const header = Array.isArray(signature) ? signature[0] : signature;
    if (!verify(rawBody, header ?? null)) {
      console.log(JSON.stringify({ ok: false, status: 401, reason: "bad signature" }));
      res.writeHead(401);
      res.end();
      return;
    }

    let eventId = null;
    let eventType = null;
    try {
      const parsed = JSON.parse(rawBody);
      eventId = parsed.eventId ?? null;
      eventType = parsed.eventType ?? null;
    } catch {
      console.log(JSON.stringify({ ok: false, status: 400, reason: "invalid json" }));
      res.writeHead(400);
      res.end();
      return;
    }

    const status = Number.isFinite(forcedStatus) ? forcedStatus : 202;
    console.log(
      JSON.stringify({
        ok: status >= 200 && status < 300,
        status,
        eventId,
        eventType,
        path: req.url,
      }),
    );
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: status === 202 ? "accepted" : "error" }));
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`mock n8n listening on http://127.0.0.1:${port}`);
});
