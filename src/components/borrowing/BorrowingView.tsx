"use client";

import { useQuery } from "convex/react";
import { ArrowDownLeft, RotateCcw, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { LoanDialogs, type LoanDialogKind } from "@/components/loans/LoanDialogs";
import { LoanStatusPill } from "@/components/loans/LoanStatusPill";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";
import { SegmentedTabs } from "@/components/shell/SegmentedTabs";
import { CategoryTile } from "@/components/tools/CategoryTile";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import { firstNameOf, formatDateRange } from "@/lib/dates";
import {
  borrowingLine,
  canCancelLoan,
  retryingEmail,
  type LoanCard,
} from "@/lib/loan-ui";

const TABS = [
  { id: "open", label: "My requests", short: "My requests" },
  { id: "past", label: "Past", short: "Past" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function BorrowingView() {
  const isReady = useStoreUserReady();
  const open = useQuery(
    api.loans.myRequests,
    isReady ? { filter: "open" } : "skip",
  );
  const past = useQuery(
    api.loans.myRequests,
    isReady ? { filter: "past" } : "skip",
  );
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: TabId = isTab(tabParam) ? tabParam : "open";
  const [dialogLoan, setDialogLoan] = useState<LoanCard | null>(null);
  const [dialog, setDialog] = useState<LoanDialogKind>(null);
  const list = tab === "open" ? open : past;

  function setTab(next: TabId) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "open") {
      params.delete("tab");
    } else {
      params.set("tab", next);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Borrowing"
          subtitle="Requests you've sent and tools you're borrowing."
        />
        <Link
          href="/browse"
          className="mb-5 hidden h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-[550] min-[744px]:inline-flex"
        >
          <Search className="size-[18px]" />
          Find a tool
        </Link>
      </div>

      <SegmentedTabs
        tabs={[
          { ...TABS[0], count: open?.length },
          { ...TABS[1], count: past?.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {list === undefined ? (
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading requests…
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          title={
            tab === "open"
              ? "You're not borrowing anything"
              : "Nothing here yet"
          }
          description="Browse what neighbors are lending and request the days you need."
          icon={<ArrowDownLeft className="size-[22px]" />}
          action={
            <Link
              href="/browse"
              className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-[550] text-white"
            >
              Browse tools
            </Link>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-[20px] bg-surface min-[744px]:rounded-3xl">
          {list.map((loan) => (
            <div
              key={loan.id}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-t border-line-2 px-3.5 py-3 first:border-t-0 min-[744px]:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
            >
              <CategoryTile category={loan.category} />
              <Link href={`/loans/${loan.id}`} className="min-w-0">
                <div className="truncate font-semibold">
                  {loan.toolName}{" "}
                  <span className="font-[450] text-muted">
                    from {firstNameOf(loan.owner.displayName)}
                  </span>
                </div>
                <div className="text-[13px] text-muted">
                  {formatDateRange(loan.startDate, loan.endDate)}.{" "}
                  {borrowingLine(loan)}
                </div>
              </Link>
              <div className="col-span-2 flex flex-wrap items-center gap-2 min-[744px]:col-span-1">
                <LoanStatusPill displayState={loan.displayState} />
                {retryingEmail(loan) ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-wait-bg px-2 py-1 text-[12px] font-semibold text-wait">
                    <RotateCcw className="size-3" strokeWidth={2.2} />
                    Retrying email
                  </span>
                ) : null}
              </div>
              <div className="col-span-2 flex gap-2 min-[744px]:col-span-1">
                {canCancelLoan(loan) ? (
                  <button
                    type="button"
                    className="inline-flex h-9 items-center rounded-full px-3 text-[13px] font-[550] text-bad"
                    onClick={() => {
                      setDialogLoan(loan);
                      setDialog("cancel");
                    }}
                  >
                    Cancel
                  </button>
                ) : null}
                <Link
                  href={`/loans/${loan.id}`}
                  className="inline-flex h-9 items-center rounded-full border border-line px-3 text-[13px] font-[550]"
                >
                  Details
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      <LoanDialogs
        loan={dialogLoan}
        kind={dialog}
        onClose={() => {
          setDialog(null);
          setDialogLoan(null);
        }}
      />
    </>
  );
}
