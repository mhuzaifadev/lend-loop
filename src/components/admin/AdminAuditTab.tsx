"use client";

import { usePaginatedQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { EmptyState } from "@/components/shell/EmptyState";
import { auditActionLabel } from "@/lib/admin-ui";
import { formatAskedAt } from "@/lib/dates";

export function AdminAuditTab() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.listAuditLog,
    {},
    { initialNumItems: 24 },
  );

  if (status === "LoadingFirstPage") {
    return (
      <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
        Loading audit log…
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <EmptyState
        title="No admin actions yet"
        description="Removals, Trusted Lender changes and role changes show up here."
      />
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-[20px] bg-surface">
        <div className="hidden grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] gap-3 border-b border-line-2 px-4 py-3 text-[12.5px] font-[550] text-muted min-[744px]:grid">
          <span>Action</span>
          <span>Actor</span>
          <span>Target</span>
          <span>When</span>
        </div>
        {results.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-line-2 px-4 py-3 first:border-t-0 min-[744px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] min-[744px]:first:border-t"
          >
            <div className="min-w-0">
              <div className="truncate font-semibold">
                {auditActionLabel(row.action)}
              </div>
              <div className="mt-0.5 truncate text-[13px] text-muted min-[744px]:hidden">
                {row.actorName}, {row.targetLabel}
              </div>
              {row.reason ? (
                <div className="mt-0.5 truncate text-[13px] text-muted">
                  {row.reason}
                </div>
              ) : null}
            </div>
            <span className="hidden truncate text-sm min-[744px]:block">
              {row.actorName}
            </span>
            <span className="hidden truncate text-sm min-[744px]:block">
              {row.targetLabel}
            </span>
            <span className="text-[13px] text-muted">
              {formatAskedAt(row.createdAt)}
            </span>
          </div>
        ))}
      </div>

      {status === "CanLoadMore" ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            className="inline-flex h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-[550]"
            onClick={() => loadMore(24)}
          >
            Load more
          </button>
        </div>
      ) : null}
    </>
  );
}
