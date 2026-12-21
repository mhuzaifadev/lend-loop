"use client";

import { usePaginatedQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { LoanStatusPill } from "@/components/loans/LoanStatusPill";
import { EmptyState } from "@/components/shell/EmptyState";
import { formatDateRange } from "@/lib/dates";
import {
  LOAN_FILTERS,
  type LoanFilterId,
} from "@/lib/admin-ui";
import { cn } from "@/lib/utils";

export function AdminLoansTab({
  filter,
  onFilter,
}: {
  filter: LoanFilterId;
  onFilter: (next: LoanFilterId) => void;
}) {
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.listLoans,
    filter === "all" ? {} : { status: filter },
    { initialNumItems: 24 },
  );

  return (
    <>
      <div className="mb-3 flex gap-1 overflow-x-auto">
        {LOAN_FILTERS.map((item) => {
          const selected = item.id === filter;
          return (
            <button
              key={item.id}
              type="button"
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-full px-3 text-sm font-[550]",
                selected ? "bg-ink text-white" : "bg-surface text-ink-2",
              )}
              onClick={() => onFilter(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {status === "LoadingFirstPage" ? (
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading loans…
        </div>
      ) : results.length === 0 ? (
        <EmptyState
          title="No loans here"
          description="Loans in this filter will show up here."
        />
      ) : (
        <div className="overflow-hidden rounded-[20px] bg-surface">
          <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto] gap-3 border-b border-line-2 px-4 py-3 text-[12.5px] font-[550] text-muted min-[744px]:grid">
            <span>Tool</span>
            <span>Lender</span>
            <span className="max-[1179px]:hidden">Borrower</span>
            <span>Dates</span>
            <span>Status</span>
          </div>
          {results.map((loan) => (
            <div
              key={loan.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-line-2 px-4 py-3 first:border-t-0 min-[744px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.1fr)_auto] min-[744px]:first:border-t"
            >
              <div className="min-w-0">
                <div className="truncate font-semibold">{loan.toolName}</div>
                <div className="mt-0.5 truncate text-[13px] text-muted min-[744px]:hidden">
                  {loan.ownerName} to {loan.borrowerName}
                </div>
              </div>
              <span className="hidden truncate text-sm min-[744px]:block">
                {loan.ownerName}
              </span>
              <span className="hidden truncate text-sm min-[1180px]:block">
                {loan.borrowerName}
              </span>
              <span className="hidden text-sm text-muted min-[744px]:block">
                {formatDateRange(loan.startDate, loan.endDate)}
              </span>
              <LoanStatusPill displayState={loan.displayState} />
            </div>
          ))}
        </div>
      )}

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
