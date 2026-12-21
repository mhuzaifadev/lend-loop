"use client";

import { useQuery } from "convex/react";
import { Check, ChevronLeft, MapPin } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ActivityTimeline } from "@/components/loans/ActivityTimeline";
import { LoanDialogs, type LoanDialogKind } from "@/components/loans/LoanDialogs";
import { LoanProgress } from "@/components/loans/LoanProgress";
import { LoanStatusPill } from "@/components/loans/LoanStatusPill";
import { QueryErrorBoundary } from "@/components/loans/QueryErrorBoundary";
import { EmptyState } from "@/components/shell/EmptyState";
import { CategoryTile } from "@/components/tools/CategoryTile";
import { TrustedBadge } from "@/components/tools/TrustedBadge";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import {
  firstNameOf,
  formatWeekdayDate,
} from "@/lib/dates";
import {
  canCancelLoan,
  canMarkReturned,
  daysLabel,
} from "@/lib/loan-ui";

export function LoanView({ loanId }: { loanId: string }) {
  return (
    <QueryErrorBoundary
      title="Not available"
      description="That listing or loan isn't available. It may have been removed, or it isn't yours."
    >
      <LoanBody loanId={loanId} />
    </QueryErrorBoundary>
  );
}

function LoanBody({ loanId }: { loanId: string }) {
  const isReady = useStoreUserReady();
  const loan = useQuery(
    api.loans.get,
    isReady ? { loanId: loanId as Id<"loans"> } : "skip",
  );
  const [dialog, setDialog] = useState<LoanDialogKind>(null);

  if (!isReady || loan === undefined) {
    return (
      <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
        Loading loan…
      </div>
    );
  }

  if (loan === null) {
    return (
      <EmptyState
        title="Not available"
        description="That listing or loan isn't available. It may have been removed, or it isn't yours."
      />
    );
  }

  const backHref = loan.viewerRole === "owner" ? "/lending" : "/borrowing";
  const backLabel = loan.viewerRole === "owner" ? "Lending" : "Borrowing";
  const subtitle =
    loan.viewerRole === "owner"
      ? `You're lending to ${loan.borrower.displayName}`
      : loan.viewerRole === "borrower"
        ? `Borrowing from ${loan.owner.displayName}`
        : `${loan.owner.displayName} to ${loan.borrower.displayName}`;

  return (
    <>
      <Link
        href={backHref}
        className="mt-1 mb-1 inline-flex items-center gap-1 text-sm font-[550] text-ink-2"
      >
        <ChevronLeft className="size-[18px]" />
        {backLabel}
      </Link>
      <div className="my-2 mb-[18px] flex flex-wrap items-start justify-between gap-3 min-[744px]:mt-4 min-[744px]:mb-7">
        <div className="flex items-center gap-4">
          <CategoryTile category={loan.category} size="lg" />
          <div>
            <h1 className="text-[26px] leading-[1.05] font-semibold tracking-[-0.03em] min-[744px]:text-[40px]">
              {loan.toolName}
            </h1>
            <p className="mt-1 text-[14.5px] text-muted">{subtitle}</p>
          </div>
        </div>
        <LoanStatusPill displayState={loan.displayState} />
      </div>

      <div className="grid gap-4 min-[1180px]:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <section className="rounded-[20px] bg-surface p-4 min-[744px]:rounded-3xl min-[744px]:p-6">
          <LoanProgress loan={loan} />
          <div className="my-5 h-px bg-line-2" />
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 text-sm">
            <dt className="text-muted">Dates</dt>
            <dd className="font-[550]">
              {formatWeekdayDate(loan.startDate)} to{" "}
              {formatWeekdayDate(loan.endDate)}{" "}
              <span className="font-[450] text-muted">
                ({daysLabel(loan.startDate, loan.endDate)})
              </span>
            </dd>
            {loan.handoffNote ? (
              <>
                <dt className="text-muted">Pickup</dt>
                <dd className="flex items-start gap-2 font-[550]">
                  <MapPin className="mt-0.5 size-[17px]" />
                  {loan.handoffNote}
                </dd>
              </>
            ) : null}
            {loan.note ? (
              <>
                <dt className="text-muted">
                  {loan.viewerRole === "borrower"
                    ? "Your note"
                    : `${firstNameOf(loan.borrower.displayName)}'s note`}
                </dt>
                <dd>“{loan.note}”</dd>
              </>
            ) : null}
            {loan.declineReason ? (
              <>
                <dt className="text-muted">Reason</dt>
                <dd>{loan.declineReason}</dd>
              </>
            ) : null}
            {loan.status === "cancelled" && loan.cancelledBy === "system" ? (
              <>
                <dt className="text-muted">Reason</dt>
                <dd>Those dates were taken</dd>
              </>
            ) : null}
            <dt className="text-muted">Lender</dt>
            <dd className="flex flex-wrap items-center gap-2 font-[550]">
              {loan.owner.displayName}
              {loan.owner.isTrustedLender ? <TrustedBadge /> : null}
            </dd>
            <dt className="text-muted">Borrower</dt>
            <dd className="font-[550]">{loan.borrower.displayName}</dd>
          </dl>

          <div className="mt-6 flex flex-wrap gap-2.5">
            {loan.viewerRole === "owner" && loan.status === "requested" ? (
              <>
                <button
                  type="button"
                  className="inline-flex h-11 items-center rounded-full border border-line px-4 text-sm font-[550]"
                  onClick={() => setDialog("decline")}
                >
                  Decline
                </button>
                <button
                  type="button"
                  className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-[550] text-white"
                  onClick={() => setDialog("approve")}
                >
                  Approve
                </button>
              </>
            ) : null}
            {canMarkReturned(loan) ? (
              <button
                type="button"
                className="inline-flex h-11 items-center gap-1.5 rounded-full bg-ink px-4 text-sm font-[550] text-white"
                onClick={() => setDialog("return")}
              >
                <Check className="size-4" strokeWidth={2.2} />
                It&apos;s back
              </button>
            ) : null}
            {loan.viewerRole === "borrower" && canCancelLoan(loan) ? (
              <button
                type="button"
                className="inline-flex h-11 items-center rounded-full bg-bad-bg px-4 text-sm font-[550] text-bad"
                onClick={() => setDialog("cancel")}
              >
                {loan.status === "requested" ? "Cancel request" : "Cancel loan"}
              </button>
            ) : null}
          </div>
          {loan.viewerRole === "borrower" &&
          loan.status === "approved" &&
          !canCancelLoan(loan) ? (
            <p className="mt-4 text-[13px] text-muted">
              When you hand it back, {firstNameOf(loan.owner.displayName)}{" "}
              confirms the return here.
            </p>
          ) : null}
        </section>

        <section className="rounded-[20px] bg-surface p-4 min-[744px]:rounded-3xl min-[744px]:p-6">
          <h2 className="mb-4 text-xl font-semibold tracking-[-0.02em]">
            Activity
          </h2>
          <ActivityTimeline items={loan.activity} />
        </section>
      </div>

      <LoanDialogs loan={loan} kind={dialog} onClose={() => setDialog(null)} />
    </>
  );
}
