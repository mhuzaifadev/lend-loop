import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { env } from "./_generated/server";
import { httpAction } from "./lib/functions";
import { verifySignature } from "./lib/hmac";

const MAX_BODY_BYTES = 32 * 1024;
const MAX_SKEW_MS = 300 * 1000;

const UNAUTHORIZED = new Response(null, { status: 401 });

type SignedBody = {
  v: unknown;
  aud: unknown;
  requestId: unknown;
  sentAt: unknown;
  [key: string]: unknown;
};

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function inboundSecrets(): string[] {
  return [env.N8N_TO_CONVEX_SECRET, env.N8N_TO_CONVEX_SECRET_PREVIOUS].filter(
    (value): value is string => Boolean(value && value.trim()),
  );
}

function isRecord(value: unknown): value is SignedBody {
  return typeof value === "object" && value !== null;
}

function withSignedBody(
  aud: string,
  handler: (
    ctx: Parameters<Parameters<typeof httpAction>[0]>[0],
    body: SignedBody,
  ) => Promise<Response>,
) {
  return httpAction(async (ctx, request) => {
    const contentLength = request.headers.get("Content-Length");
    if (contentLength && Number(contentLength) > MAX_BODY_BYTES) {
      return new Response(null, { status: 413 });
    }

    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      return new Response(null, { status: 413 });
    }

    const secrets = inboundSecrets();
    const signatureOk = await verifySignature(
      secrets,
      rawBody,
      request.headers.get("X-LendLoop-Signature"),
    );
    if (!signatureOk) {
      return UNAUTHORIZED;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody) as unknown;
    } catch {
      return UNAUTHORIZED;
    }
    if (!isRecord(parsed)) {
      return UNAUTHORIZED;
    }
    if (parsed.aud !== aud) {
      return UNAUTHORIZED;
    }
    if (typeof parsed.sentAt !== "number" || !Number.isFinite(parsed.sentAt)) {
      return UNAUTHORIZED;
    }
    if (Math.abs(Date.now() - parsed.sentAt) > MAX_SKEW_MS) {
      return UNAUTHORIZED;
    }
    if (typeof parsed.requestId !== "string" || parsed.requestId.length === 0) {
      return UNAUTHORIZED;
    }

    const consumed = await ctx.runMutation(internal.integration.consumeNonce, {
      requestId: parsed.requestId,
    });
    if (!consumed) {
      return json({ duplicate: true });
    }

    return await handler(ctx, parsed);
  });
}

const http = httpRouter();

http.route({
  path: "/health",
  method: "GET",
  handler: httpAction(async () => json({ ok: true })),
});

http.route({
  path: "/n8n/overdue-loans",
  method: "POST",
  handler: withSignedBody("convex:overdue-loans", async (ctx, body) => {
    if (typeof body.asOfDate !== "string" || typeof body.runId !== "string") {
      return json({ error: "invalid" }, 400);
    }
    try {
      const result = await ctx.runMutation(internal.reminders.leaseOverdue, {
        asOfDate: body.asOfDate,
        runId: body.runId,
      });
      return json(result);
    } catch {
      return json({ error: "invalid" }, 400);
    }
  }),
});

http.route({
  path: "/n8n/reminders",
  method: "POST",
  handler: withSignedBody("convex:reminders", async (ctx, body) => {
    if (
      typeof body.reminderKey !== "string" ||
      (body.status !== "sent" && body.status !== "failed") ||
      typeof body.runId !== "string"
    ) {
      return json({ error: "invalid" }, 400);
    }
    const result = await ctx.runMutation(internal.reminders.recordResult, {
      reminderKey: body.reminderKey,
      status: body.status,
      runId: body.runId,
      error: typeof body.error === "string" ? body.error : undefined,
    });
    return json(result);
  }),
});

http.route({
  path: "/n8n/notification-status",
  method: "POST",
  handler: withSignedBody("convex:notification-status", async (ctx, body) => {
    if (
      typeof body.eventId !== "string" ||
      (body.status !== "notified" && body.status !== "failed") ||
      typeof body.channel !== "string"
    ) {
      return json({ error: "invalid" }, 400);
    }
    const result = await ctx.runMutation(internal.notifications.recordStatus, {
      eventId: body.eventId,
      status: body.status,
      channel: body.channel,
      error: typeof body.error === "string" ? body.error : undefined,
    });
    return json(result);
  }),
});

http.route({
  path: "/n8n/workflow-errors",
  method: "POST",
  handler: withSignedBody("convex:workflow-errors", async (ctx, body) => {
    if (
      typeof body.errorKey !== "string" ||
      typeof body.workflowName !== "string" ||
      typeof body.executionId !== "string" ||
      typeof body.message !== "string"
    ) {
      return json({ error: "invalid" }, 400);
    }
    const result = await ctx.runMutation(
      internal.integration.recordWorkflowError,
      {
        errorKey: body.errorKey,
        workflowName: body.workflowName,
        executionId: body.executionId,
        nodeName: typeof body.nodeName === "string" ? body.nodeName : undefined,
        message: body.message,
        executionUrl:
          typeof body.executionUrl === "string" ? body.executionUrl : undefined,
      },
    );
    return json(result);
  }),
});

export default http;
