"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { ExternalLink, RotateCcw, TriangleAlert, Zap } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { QueryErrorBoundary } from "@/components/loans/QueryErrorBoundary";
import { EmptyState } from "@/components/shell/EmptyState";
import { convexErrorMessage } from "@/lib/convex-error";
import { formatRelativeTime } from "@/lib/dates";

type LogRow = {
  id: string;
  kind: "error" | "email" | "reminder";
  title: string;
  detail: string;
  nextStep: string;
  at: number;
  tone: "neutral" | "success" | "warning" | "danger";
  retryable: boolean;
  stale: boolean;
  outboxId?: Id<"notificationOutbox">;
  errorId?: Id<"automationErrors">;
  executionUrl?: string;
  technicalDetail?: string;
  resolvedAt?: number;
};

function RowIcon({ row }: { row: LogRow }) {
  const Icon = row.tone === "danger" || row.tone === "warning" ? TriangleAlert : Zap;
  const tone =
    row.tone === "danger"
      ? "bg-bad-bg text-bad"
      : row.tone === "warning"
        ? "bg-wait-bg text-wait"
        : row.tone === "success"
          ? "bg-ok-bg text-ok"
          : "bg-sunken text-muted";
  return (
    <span className={`grid size-10 shrink-0 place-items-center rounded-[14px] ${tone}`}>
      <Icon className="size-5" />
    </span>
  );
}

function AutomationRow({
  row,
  onRetry,
  onResolve,
  busy,
}: {
  row: LogRow;
  onRetry: (outboxId: Id<"notificationOutbox">) => void;
  onResolve: (errorId: Id<"automationErrors">) => void;
  busy: boolean;
}) {
  const [showDetail, setShowDetail] = useState(false);
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 border-t border-line-2 px-4 py-3 first:border-t-0 min-[744px]:grid-cols-[auto_minmax(0,1fr)_auto]">
      <RowIcon row={row} />
      <div className="min-w-0">
        <div className="font-semibold">{row.title}</div>
        <p className="mt-0.5 text-[13px] text-muted">
          {row.detail} {formatRelativeTime(row.at)}
        </p>
        <p className="mt-1 text-[13px] text-ink-2">{row.nextStep}</p>
        {row.technicalDetail ? (
          <div className="mt-2">
            <button
              type="button"
              className="text-[13px] font-[550] text-ink-2 underline-offset-2 hover:underline"
              onClick={() => setShowDetail((open) => !open)}
            >
              {showDetail ? "Hide technical detail" : "Technical detail"}
            </button>
            {showDetail ? (
              <p className="mt-1 text-[13px] text-muted">{row.technicalDetail}</p>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="col-span-2 flex flex-wrap gap-2 min-[744px]:col-span-1 min-[744px]:justify-end">
        {row.executionUrl ? (
          <a
            href={row.executionUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-[550]"
          >
            <ExternalLink className="size-3.5" />
            Open in n8n
          </a>
        ) : null}
        {row.retryable && row.outboxId ? (
          <button
            type="button"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-[13px] font-[550] text-white disabled:opacity-60"
            disabled={busy}
            onClick={() => {
              if (row.outboxId) {
                onRetry(row.outboxId);
              }
            }}
          >
            <RotateCcw className="size-3.5" />
            Retry
          </button>
        ) : null}
        {row.errorId && row.resolvedAt === undefined ? (
          <button
            type="button"
            className="inline-flex h-9 items-center rounded-full border border-line px-3 text-[13px] font-[550] disabled:opacity-60"
            disabled={busy}
            onClick={() => {
              if (row.errorId) {
                onResolve(row.errorId);
              }
            }}
          >
            Mark handled
          </button>
        ) : null}
        {row.resolvedAt !== undefined ? (
          <span className="inline-flex h-9 items-center rounded-full bg-sunken px-3 text-[13px] font-[550] text-muted">
            Handled
          </span>
        ) : null}
      </div>
    </div>
  );
}

function LogList({
  title,
  rows,
  status,
  onLoadMore,
  onRetry,
  onResolve,
  busy,
  empty,
}: {
  title: string;
  rows: LogRow[];
  status: "LoadingFirstPage" | "LoadingMore" | "CanLoadMore" | "Exhausted";
  onLoadMore: () => void;
  onRetry: (outboxId: Id<"notificationOutbox">) => void;
  onResolve: (errorId: Id<"automationErrors">) => void;
  busy: boolean;
  empty: string;
}) {
  return (
    <section>
      <h2 className="mb-3 text-xl font-semibold tracking-[-0.02em]">{title}</h2>
      {status === "LoadingFirstPage" ? (
        <div className="rounded-[20px] bg-surface px-6 py-8 text-center text-muted">
          Loading…
        </div>
      ) : rows.length === 0 ? (
        <p className="rounded-[20px] bg-surface px-6 py-8 text-center text-muted">{empty}</p>
      ) : (
        <div className="overflow-hidden rounded-[20px] bg-surface">
          {rows.map((row) => (
            <AutomationRow
              key={`${row.kind}-${row.id}`}
              row={row}
              busy={busy}
              onRetry={onRetry}
              onResolve={onResolve}
            />
          ))}
        </div>
      )}
      {status === "CanLoadMore" ? (
        <div className="mt-3 flex justify-center">
          <button
            type="button"
            className="inline-flex h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-[550]"
            onClick={onLoadMore}
          >
            Load more
          </button>
        </div>
      ) : null}
    </section>
  );
}

function AutomationBody() {
  const errors = usePaginatedQuery(
    api.admin.automationLog,
    { kind: "errors" },
    { initialNumItems: 20 },
  );
  const failed = usePaginatedQuery(
    api.admin.automationLog,
    { kind: "outbox_failed" },
    { initialNumItems: 20 },
  );
  const reminders = usePaginatedQuery(
    api.admin.automationLog,
    { kind: "reminders" },
    { initialNumItems: 20 },
  );
  const emails = usePaginatedQuery(
    api.admin.automationLog,
    { kind: "recent_emails" },
    { initialNumItems: 20 },
  );
  const recentReminders = usePaginatedQuery(
    api.admin.automationLog,
    { kind: "recent_reminders" },
    { initialNumItems: 20 },
  );
  const retry = useMutation(api.admin.retryNotification);
  const resolve = useMutation(api.admin.resolveAutomationError);
  const [busy, setBusy] = useState(false);

  async function onRetry(outboxId: Id<"notificationOutbox">) {
    setBusy(true);
    try {
      const result = await retry({ outboxId });
      toast.success(result.retried ? "Retrying now" : "Already queued");
    } catch (error) {
      toast.error(
        convexErrorMessage(error, "That email is no longer needed. Mark it handled."),
      );
    } finally {
      setBusy(false);
    }
  }

  async function onResolve(errorId: Id<"automationErrors">) {
    setBusy(true);
    try {
      await resolve({ errorId });
      toast.success("Marked handled");
    } catch (error) {
      toast.error(convexErrorMessage(error, "Could not mark that handled."));
    } finally {
      setBusy(false);
    }
  }

  const attention = [
    ...errors.results.filter((row) => row.resolvedAt === undefined),
    ...failed.results.filter((row) => row.resolvedAt === undefined),
    ...reminders.results.filter((row) => row.resolvedAt === undefined),
  ];
  const loading = [errors, failed, reminders, emails, recentReminders].some(
    (query) => query.status === "LoadingFirstPage",
  );

  if (loading) {
    return (
      <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
        Loading automation…
      </div>
    );
  }

  if (
    attention.length === 0 &&
    emails.results.length === 0 &&
    recentReminders.results.length === 0
  ) {
    return (
      <EmptyState
        icon={<Zap className="size-5" />}
        title="Nothing to review yet"
        description="Failed emails, unconfirmed reminders and workflow errors show up here."
      />
    );
  }

  return (
    <div className="grid gap-6">
      <section>
        <h2 className="mb-3 text-xl font-semibold tracking-[-0.02em]">
          Needs attention
        </h2>
        {attention.length === 0 ? (
          <p className="rounded-[20px] bg-surface px-6 py-8 text-center text-muted">
            Nothing needs you right now.
          </p>
        ) : (
          <div className="overflow-hidden rounded-[20px] bg-surface">
            {attention.map((row) => (
              <AutomationRow
                key={`attention-${row.kind}-${row.id}`}
                row={row}
                busy={busy}
                onRetry={onRetry}
                onResolve={onResolve}
              />
            ))}
          </div>
        )}
      </section>
      <LogList
        title="Recent emails"
        rows={emails.results}
        status={emails.status}
        onLoadMore={() => emails.loadMore(20)}
        onRetry={onRetry}
        onResolve={onResolve}
        busy={busy}
        empty="No emails yet."
      />
      <LogList
        title="Recent reminders"
        rows={recentReminders.results}
        status={recentReminders.status}
        onLoadMore={() => recentReminders.loadMore(20)}
        onRetry={onRetry}
        onResolve={onResolve}
        busy={busy}
        empty="No reminders yet."
      />
    </div>
  );
}

export function AdminAutomationTab() {
  return (
    <QueryErrorBoundary
      title="Automation isn't available"
      description="Refresh the page. If this keeps happening, check that you're signed in as an admin."
    >
      <AutomationBody />
    </QueryErrorBoundary>
  );
}
