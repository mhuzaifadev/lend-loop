"use client";

import { useMutation, useQuery } from "convex/react";
import {
  ArrowUpRight,
  Calendar,
  Check,
  Clock,
  Inbox,
  Package,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { LoanDialogs, type LoanDialogKind } from "@/components/loans/LoanDialogs";
import { LoanStatusPill } from "@/components/loans/LoanStatusPill";
import { ConfirmDialog } from "@/components/shell/ConfirmDialog";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";
import { SegmentedTabs } from "@/components/shell/SegmentedTabs";
import { CategoryTile } from "@/components/tools/CategoryTile";
import { OwnerAvatar } from "@/components/tools/OwnerAvatar";
import { StatusPill } from "@/components/tools/StatusPill";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import { CATEGORY_META, CONDITION_META } from "@/lib/categories";
import { convexErrorMessage } from "@/lib/convex-error";
import {
  formatAskedAt,
  formatDateRange,
  formatShortDate,
  formatWeekdayDate,
  todayIso,
} from "@/lib/dates";
import {
  canMarkReturned,
  daysLabel,
  overlapWarning,
  type LoanCard,
} from "@/lib/loan-ui";

const TABS = [
  { id: "incoming", label: "Incoming requests", short: "Requests" },
  { id: "listings", label: "My listings", short: "Listings" },
  { id: "lent", label: "Lent out", short: "Lent out" },
  { id: "history", label: "History", short: "History" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function LendingView() {
  const isReady = useStoreUserReady();
  const listings = useQuery(api.tools.mine, isReady ? {} : "skip");
  const pending = useQuery(
    api.loans.incoming,
    isReady ? { filter: "pending" } : "skip",
  );
  const lent = useQuery(
    api.loans.incoming,
    isReady ? { filter: "active" } : "skip",
  );
  const history = useQuery(
    api.loans.incoming,
    isReady ? { filter: "past" } : "skip",
  );
  const remove = useMutation(api.tools.remove);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: TabId = isTab(tabParam) ? tabParam : "listings";
  const [pendingDelete, setPendingDelete] = useState<Id<"tools"> | null>(null);
  const [dialogLoan, setDialogLoan] = useState<LoanCard | null>(null);
  const [dialog, setDialog] = useState<LoanDialogKind>(null);
  const today = todayIso();

  function setTab(next: TabId) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "listings") {
      params.delete("tab");
    } else {
      params.set("tab", next);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  async function confirmDelete() {
    if (!pendingDelete) {
      return;
    }
    try {
      await remove({ toolId: pendingDelete });
      toast.success("Listing deleted");
    } catch (error) {
      toast.error(convexErrorMessage(error, "You can delete it once it's back."));
    } finally {
      setPendingDelete(null);
    }
  }

  function openDialog(loan: LoanCard, kind: LoanDialogKind) {
    setDialogLoan(loan);
    setDialog(kind);
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Lending"
          subtitle="Requests for your tools, your listings and what's out right now."
        />
        <Link
          href="/lending/new"
          className="mb-5 hidden h-11 items-center gap-2 rounded-full bg-ink px-4 text-sm font-[550] text-white min-[744px]:inline-flex"
        >
          <Plus className="size-[18px]" strokeWidth={2.2} />
          List a tool
        </Link>
      </div>

      <SegmentedTabs
        tabs={[
          { ...TABS[0], count: pending?.length },
          { ...TABS[1], count: listings?.filter((tool) => tool.status === "active").length },
          { ...TABS[2], count: lent?.length },
          { ...TABS[3], count: history?.length },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "incoming" ? (
        pending === undefined ? (
          <LoadingCard label="Loading requests…" />
        ) : pending.length === 0 ? (
          <EmptyState
            title="No requests right now"
            description="When a neighbor asks for one of your tools, it shows up here and you get an email."
            icon={<Inbox className="size-[22px]" />}
          />
        ) : (
          <div className="grid gap-3">
            {pending.map((loan) => {
              const warning = overlapWarning(loan, pending);
              return (
                <article
                  key={loan.id}
                  className="grid gap-3 rounded-[20px] bg-surface p-4 min-[744px]:grid-cols-[auto_minmax(0,1fr)_auto] min-[744px]:items-start min-[744px]:rounded-3xl"
                >
                  <OwnerAvatar name={loan.borrower.displayName} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <b>{loan.borrower.displayName}</b>
                      <span className="text-muted">wants your</span>
                      <b>{loan.toolName.toLowerCase()}</b>
                    </div>
                    <div className="mt-1.5 flex items-center gap-1.5 text-sm font-[550]">
                      <Calendar className="size-[17px]" />
                      {formatWeekdayDate(loan.startDate)} to{" "}
                      {formatWeekdayDate(loan.endDate)}
                      <span className="font-[450] text-muted">
                        {daysLabel(loan.startDate, loan.endDate)}
                      </span>
                    </div>
                    {loan.note ? (
                      <div className="mt-2 rounded-xl bg-sunken px-3 py-2 text-sm">
                        “{loan.note}”
                      </div>
                    ) : null}
                    {warning ? (
                      <div className="mt-2 flex gap-2 rounded-xl bg-wait-bg px-3 py-2 text-[13px] text-wait">
                        <TriangleAlert className="mt-0.5 size-[17px] shrink-0" />
                        <span>{warning}</span>
                      </div>
                    ) : null}
                    <div className="mt-2.5 text-[13px] text-muted">
                      Asked {formatAskedAt(loan.createdAt)}
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 min-[744px]:flex-row">
                    <button
                      type="button"
                      className="inline-flex h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-[550]"
                      onClick={() => openDialog(loan, "decline")}
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-4 text-sm font-[550] text-white"
                      onClick={() => openDialog(loan, "approve")}
                    >
                      Approve
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : null}

      {tab === "listings" ? (
        listings === undefined ? (
          <LoadingCard label="Loading listings…" />
        ) : listings.length === 0 ? (
          <EmptyState
            title="You haven't listed anything yet"
            description="Most people start with the thing they lend out most: a drill, a ladder, a tent."
            icon={<Package className="size-[22px]" />}
            action={
              <Link
                href="/lending/new"
                className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-[550] text-white"
              >
                List a tool
              </Link>
            }
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-[20px] bg-surface min-[744px]:rounded-3xl">
              {listings.map((tool) => {
                const onLoan = tool.availability.state !== "available";
                return (
                  <div
                    key={tool.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-t border-line-2 px-3.5 py-3 first:border-t-0 min-[744px]:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
                  >
                    <CategoryTile category={tool.category} />
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{tool.name}</div>
                      <div className="text-[13px] text-muted">
                        {CATEGORY_META[tool.category].label},{" "}
                        {CONDITION_META[tool.condition].label.toLowerCase()}
                      </div>
                    </div>
                    <div className="col-span-2 flex flex-wrap items-center gap-2 min-[744px]:col-span-1">
                      {tool.status === "removed" ? (
                        <StatusPill
                          state="removed"
                          label={`Removed: ${tool.removedReason ?? "Removed"}`}
                        />
                      ) : (
                        <StatusPill
                          state={tool.availability.state}
                          backOn={tool.availability.backOn}
                        />
                      )}
                      {tool.pendingCount > 0 ? (
                        <button
                          type="button"
                          className="inline-flex h-[26px] items-center rounded-full bg-wait-bg px-2.5 text-[12.5px] font-semibold text-wait"
                          onClick={() => setTab("incoming")}
                        >
                          {tool.pendingCount}{" "}
                          {tool.pendingCount === 1 ? "request" : "requests"}
                        </button>
                      ) : null}
                    </div>
                    <div className="col-span-2 flex gap-2 min-[744px]:col-span-1">
                      {tool.status === "active" ? (
                        <>
                          <Link
                            href={`/lending/${tool.id}/edit`}
                            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-[550]"
                          >
                            <Pencil className="size-[15px]" />
                            Edit
                          </Link>
                          <button
                            type="button"
                            className="inline-flex size-9 items-center justify-center rounded-full text-bad disabled:opacity-35"
                            disabled={onLoan}
                            title={
                              onLoan
                                ? "You can delete it once it's back"
                                : `Delete ${tool.name}`
                            }
                            aria-label={`Delete ${tool.name}`}
                            onClick={() => setPendingDelete(tool.id)}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-3 px-1 text-[13px] text-muted">
              A tool that&apos;s out on loan can be deleted once it&apos;s back.
            </p>
          </>
        )
      ) : null}

      {tab === "lent" ? (
        lent === undefined ? (
          <LoadingCard label="Loading loans…" />
        ) : lent.length === 0 ? (
          <EmptyState
            title="Nothing lent out"
            description="Approved loans show up here until you confirm the tool is back."
            icon={<ArrowUpRight className="size-[22px]" />}
          />
        ) : (
          <div className="overflow-hidden rounded-[20px] bg-surface min-[744px]:rounded-3xl">
            {lent.map((loan) => {
              const reminder = [...loan.activity]
                .reverse()
                .find((item) => item.kind === "reminder");
              return (
                <div
                  key={loan.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-t border-line-2 px-3.5 py-3 first:border-t-0 min-[744px]:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
                >
                  <CategoryTile category={loan.category} />
                  <Link href={`/loans/${loan.id}`} className="min-w-0">
                    <div className="truncate font-semibold">{loan.toolName}</div>
                    <div className="text-[13px] text-muted">
                      With {loan.borrower.displayName}, due{" "}
                      {formatShortDate(loan.endDate)}
                    </div>
                  </Link>
                  <div className="col-span-2 flex flex-wrap items-center gap-2 min-[744px]:col-span-1">
                    <LoanStatusPill displayState={loan.displayState} />
                    {reminder ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-1 text-[12px] font-semibold text-muted">
                        <Zap className="size-3" strokeWidth={2.2} />
                        Reminder {formatAskedAt(reminder.at)}
                      </span>
                    ) : null}
                  </div>
                  <div className="col-span-2 min-[744px]:col-span-1">
                    {canMarkReturned(loan, today) ? (
                      <button
                        type="button"
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3 text-[13px] font-[550] text-white"
                        onClick={() => openDialog(loan, "return")}
                      >
                        <Check className="size-4" strokeWidth={2.2} />
                        It&apos;s back
                      </button>
                    ) : (
                      <span className="text-[13px] text-muted">
                        Pickup {formatShortDate(loan.startDate)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {tab === "history" ? (
        history === undefined ? (
          <LoadingCard label="Loading history…" />
        ) : history.length === 0 ? (
          <EmptyState
            title="No history yet"
            description="Finished, declined and cancelled requests show up here."
            icon={<Clock className="size-[22px]" />}
          />
        ) : (
          <div className="overflow-hidden rounded-[20px] bg-surface min-[744px]:rounded-3xl">
            {history.map((loan) => (
              <Link
                key={loan.id}
                href={`/loans/${loan.id}`}
                className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-line-2 px-3.5 py-3 first:border-t-0"
              >
                <CategoryTile category={loan.category} />
                <div className="min-w-0">
                  <div className="truncate font-semibold">{loan.toolName}</div>
                  <div className="text-[13px] text-muted">
                    With {loan.borrower.displayName},{" "}
                    {formatDateRange(loan.startDate, loan.endDate)}
                  </div>
                </div>
                <LoanStatusPill displayState={loan.displayState} />
              </Link>
            ))}
          </div>
        )
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null);
          }
        }}
        title="Delete listing"
        description="Neighbors will no longer see this tool on the board."
        confirmLabel="Delete listing"
        destructive
        onConfirm={() => {
          void confirmDelete();
        }}
      />
      <LoanDialogs
        loan={dialogLoan}
        kind={dialog}
        overlapNote={
          dialogLoan && pending
            ? overlapWarning(dialogLoan, pending)
            : undefined
        }
        onClose={() => {
          setDialog(null);
          setDialogLoan(null);
        }}
      />
    </>
  );
}

function LoadingCard({ label }: { label: string }) {
  return (
    <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
      {label}
    </div>
  );
}
