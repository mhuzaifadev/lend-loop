"use client";

import { usePaginatedQuery, useQuery } from "convex/react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Inbox,
  MapPin,
  Package,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { AttentionItem } from "@/components/home/AttentionItem";
import { KpiCard } from "@/components/home/KpiCard";
import { LoanDialogs, type LoanDialogKind } from "@/components/loans/LoanDialogs";
import { PageHeader } from "@/components/shell/PageHeader";
import { CategoryTile } from "@/components/tools/CategoryTile";
import { OwnerAvatar } from "@/components/tools/OwnerAvatar";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import {
  addIsoDays,
  firstNameOf,
  formatAskedAt,
  formatDateRange,
  formatShortDate,
  formatWeekdayDate,
  greetingForHour,
  todayIso,
} from "@/lib/dates";
import {
  daysLabel,
  overlapWarning,
  type LoanCard,
} from "@/lib/loan-ui";

export function HomeView() {
  const isReady = useStoreUserReady();
  const me = useQuery(api.users.me, isReady ? {} : "skip");
  const counts = useQuery(api.loans.counts, isReady ? {} : "skip");
  const attention = useQuery(api.loans.attention, isReady ? {} : "skip");
  const agenda = useQuery(
    api.loans.agenda,
    isReady ? { days: 7 } : "skip",
  );
  const nearby = usePaginatedQuery(
    api.tools.list,
    isReady ? { availability: "available" as const } : "skip",
    { initialNumItems: 12 },
  );
  const [dialogLoan, setDialogLoan] = useState<LoanCard | null>(null);
  const [dialog, setDialog] = useState<LoanDialogKind>(null);

  const pending = useMemo(
    () => attention?.incoming.map((item) => item.loan) ?? [],
    [attention],
  );
  const nearbyTools = nearby.results
    .filter((tool) => !tool.owner.isMe && tool.availability.state === "available")
    .slice(0, 4);

  const attentionCount =
    (attention?.incoming.length ?? 0) +
    (attention?.overdue.length ?? 0) +
    (attention?.nextPickup ? 1 : 0);

  const greeting = me
    ? `${greetingForHour()}, ${firstNameOf(me.displayName)}`
    : "Home";
  const subtitle = !attention
    ? "See what needs you today."
    : attentionCount === 0
      ? "You're all caught up."
      : attentionCount === 1
        ? "1 thing needs you today."
        : `${attentionCount} things need you today.`;

  function openDialog(loan: LoanCard, kind: LoanDialogKind) {
    setDialogLoan(loan);
    setDialog(kind);
  }

  return (
    <>
      <PageHeader title={greeting} subtitle={subtitle} />

      <div className="mb-5 grid grid-cols-2 gap-3 min-[1180px]:grid-cols-4">
        <KpiCard
          href="/lending?tab=incoming"
          label="Requests for your tools"
          value={counts?.incomingPending ?? 0}
          foot={
            counts?.incomingPending
              ? "Waiting on your reply"
              : "Nothing waiting"
          }
          icon={<Inbox className="size-[18px]" />}
        />
        <KpiCard
          href="/lending?tab=lent"
          label="Lent out"
          value={counts?.lentOut ?? 0}
          foot={
            counts?.lentOverdue ? (
              <span className="font-semibold text-bad">
                {counts.lentOverdue} overdue
              </span>
            ) : (
              "All on time"
            )
          }
          icon={<ArrowUpRight className="size-[18px]" />}
        />
        <KpiCard
          href="/borrowing"
          label="You're borrowing"
          value={counts?.borrowingActive ?? 0}
          foot={
            counts?.nextPickup
              ? `Next pickup ${formatShortDate(counts.nextPickup)}`
              : "Nothing active"
          }
          icon={<ArrowDownLeft className="size-[18px]" />}
        />
        <KpiCard
          href="/lending"
          label="Your listings"
          value={counts?.listingsActive ?? 0}
          foot={`${counts?.listingsAvailable ?? 0} available now`}
          icon={<Package className="size-[18px]" />}
        />
      </div>

      <div className="grid gap-4 min-[1180px]:grid-cols-[1.75fr_1fr]">
        <section className="rounded-[20px] bg-surface p-4 min-[744px]:rounded-3xl min-[744px]:p-5">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-[-0.02em]">
              Needs your attention
            </h2>
            {attention?.incoming.length ? (
              <Link
                href="/lending?tab=incoming"
                className="inline-flex items-center gap-1 text-sm font-[550] text-ink-2"
              >
                All requests
                <ChevronRight className="size-4" />
              </Link>
            ) : null}
          </div>
          {!attention ? (
            <p className="py-8 text-center text-muted">Loading…</p>
          ) : attentionCount === 0 ? (
            <div className="px-2 py-8 text-center">
              <span className="mx-auto mb-3 grid size-12 place-items-center rounded-[14px] bg-ok-bg text-ok">
                <Check className="size-6" strokeWidth={2.2} />
              </span>
              <h3 className="font-semibold">You&apos;re all caught up</h3>
              <p className="mt-1 text-muted">
                New requests and overdue tools show up here.
              </p>
            </div>
          ) : (
            <div>
              {attention.incoming.map(({ loan, overlapsApproved }) => {
                const clash = overlapWarning(loan, pending);
                return (
                  <AttentionItem
                    key={loan.id}
                    leading={<OwnerAvatar name={loan.borrower.displayName} />}
                    title={`${firstNameOf(loan.borrower.displayName)} wants your ${loan.toolName.toLowerCase()}`}
                    meta={`${formatDateRange(loan.startDate, loan.endDate)}, ${daysLabel(loan.startDate, loan.endDate)}`}
                    extra={
                      <>
                        {loan.note ? (
                          <div className="mt-2 rounded-xl bg-sunken px-3 py-2 text-sm">
                            “{loan.note}”
                          </div>
                        ) : null}
                        {clash || overlapsApproved ? (
                          <div className="mt-2 rounded-xl bg-wait-bg px-3 py-2 text-[13px] text-wait">
                            {clash ??
                              "These dates overlap an approved loan. Approving this request cancels the other overlapping request automatically."}
                          </div>
                        ) : null}
                      </>
                    }
                    actions={
                      <>
                        <button
                          type="button"
                          className="inline-flex h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-[550] min-[744px]:h-9"
                          onClick={() => openDialog(loan, "decline")}
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-4 text-sm font-[550] text-white min-[744px]:h-9"
                          onClick={() => openDialog(loan, "approve")}
                        >
                          Approve
                        </button>
                      </>
                    }
                  />
                );
              })}
              {attention.overdue.map(({ loan, lastReminderAt }) => (
                <AttentionItem
                  key={loan.id}
                  leading={<CategoryTile category={loan.category} />}
                  title={`${loan.toolName} is ${loan.displayState.replace("Overdue ", "")} overdue`}
                  meta={`With ${firstNameOf(loan.borrower.displayName)}, was due ${formatShortDate(loan.endDate)}`}
                  extra={
                    lastReminderAt ? (
                      <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-sunken px-2 py-1 text-[12px] font-semibold text-muted">
                        <Zap className="size-3" strokeWidth={2.2} />
                        Reminder sent {formatAskedAt(lastReminderAt)}
                      </div>
                    ) : null
                  }
                  actions={
                    <>
                      <Link
                        href={`/loans/${loan.id}`}
                        className="inline-flex h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-[550] min-[744px]:h-9"
                      >
                        Details
                      </Link>
                      <button
                        type="button"
                        className="inline-flex h-11 items-center justify-center rounded-full bg-ink px-4 text-sm font-[550] text-white min-[744px]:h-9"
                        onClick={() => openDialog(loan, "return")}
                      >
                        It&apos;s back
                      </button>
                    </>
                  }
                />
              ))}
              {attention.nextPickup ? (
                <AttentionItem
                  leading={
                    <CategoryTile category={attention.nextPickup.category} />
                  }
                  title={`Pick up the ${attention.nextPickup.toolName.toLowerCase()} from ${firstNameOf(attention.nextPickup.owner.displayName)}`}
                  meta={`${formatWeekdayDate(attention.nextPickup.startDate)}, return by ${formatWeekdayDate(attention.nextPickup.endDate)}`}
                  extra={
                    attention.nextPickup.handoffNote ? (
                      <div className="mt-2 flex items-center gap-2 rounded-xl bg-sunken px-3 py-2 text-sm">
                        <MapPin className="size-4" />
                        {attention.nextPickup.handoffNote}
                      </div>
                    ) : null
                  }
                  actions={
                    <Link
                      href={`/loans/${attention.nextPickup.id}`}
                      className="inline-flex h-11 items-center justify-center rounded-full border border-line px-4 text-sm font-[550] min-[744px]:h-9"
                    >
                      View loan
                    </Link>
                  }
                />
              ) : null}
            </div>
          )}
        </section>

        <div className="grid gap-4 min-[744px]:max-[1179px]:grid-cols-2 min-[1180px]:grid-cols-1">
          <section className="rounded-[20px] bg-surface p-4 min-[744px]:rounded-3xl min-[744px]:p-5">
            <h2 className="mb-3 text-xl font-semibold tracking-[-0.02em]">
              Next 7 days
            </h2>
            {!agenda ? (
              <p className="text-muted">Loading…</p>
            ) : agenda.length === 0 ? (
              <p className="text-muted">No pickups or returns this week.</p>
            ) : (
              <AgendaList items={agenda} />
            )}
          </section>
          <section className="rounded-[20px] bg-surface p-4 min-[744px]:rounded-3xl min-[744px]:p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xl font-semibold tracking-[-0.02em]">
                New nearby
              </h2>
              <Link
                href="/browse"
                className="inline-flex items-center gap-1 text-sm font-[550] text-ink-2"
              >
                Browse
                <ChevronRight className="size-4" />
              </Link>
            </div>
            {nearby.status === "LoadingFirstPage" ? (
              <p className="text-muted">Loading…</p>
            ) : nearbyTools.length === 0 ? (
              <p className="text-muted">
                No new tools nearby. Check Browse for what neighbors are lending.
              </p>
            ) : (
              nearbyTools.map((tool) => (
                <Link
                  key={tool.id}
                  href={`/browse?tool=${tool.id}`}
                  className="flex items-center gap-3 border-t border-line-2 py-3 first:border-t-0"
                >
                  <CategoryTile category={tool.category} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-[550]">{tool.name}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {tool.owner.displayName}
                    </span>
                  </span>
                  <ChevronRight className="size-[18px] text-muted" />
                </Link>
              ))
            )}
          </section>
        </div>
      </div>

      <LoanDialogs
        loan={dialogLoan}
        kind={dialog}
        overlapNote={
          dialogLoan ? overlapWarning(dialogLoan, pending) : undefined
        }
        onClose={() => {
          setDialog(null);
          setDialogLoan(null);
        }}
      />
    </>
  );
}

function AgendaList({
  items,
}: {
  items: Array<{
    kind: "pickup" | "return";
    date: string;
    loan: LoanCard;
  }>;
}) {
  const today = todayIso();
  return (
    <div>
      {items.map((item, index) => {
        const label =
          item.date === today
            ? "Today"
            : item.date === addIsoDays(today, 1)
              ? "Tomorrow"
              : formatWeekdayDate(item.date);
        const previous = items[index - 1];
        const previousLabel = previous
          ? previous.date === today
            ? "Today"
            : previous.date === addIsoDays(today, 1)
              ? "Tomorrow"
              : formatWeekdayDate(previous.date)
          : "";
        const showDay = label !== previousLabel;
        const mine = item.loan.viewerRole === "borrower";
        const title =
          item.kind === "pickup"
            ? mine
              ? `Pick up ${item.loan.toolName.toLowerCase()}`
              : `${firstNameOf(item.loan.borrower.displayName)} picks up ${item.loan.toolName.toLowerCase()}`
            : mine
              ? `Return ${item.loan.toolName.toLowerCase()}`
              : `${firstNameOf(item.loan.borrower.displayName)} returns ${item.loan.toolName.toLowerCase()}`;
        const meta =
          item.kind === "pickup"
            ? mine
              ? `From ${firstNameOf(item.loan.owner.displayName)}`
              : "From you"
            : mine
              ? `To ${firstNameOf(item.loan.owner.displayName)}`
              : "To you";
        return (
          <div key={`${item.loan.id}-${item.kind}-${item.date}`}>
            {showDay ? (
              <div className="mt-3 mb-1 text-[12.5px] font-semibold text-muted first:mt-0">
                {label}
              </div>
            ) : null}
            <Link
              href={`/loans/${item.loan.id}`}
              className="flex items-start gap-2.5 py-1.5"
            >
              <span
                className={`mt-1.5 size-2 shrink-0 rounded-full ${
                  item.kind === "pickup" ? "bg-blue" : "bg-ink"
                }`}
              />
              <span>
                <span className="block font-[550]">{title}</span>
                <span className="block text-[13px] text-muted">{meta}</span>
              </span>
            </Link>
          </div>
        );
      })}
    </div>
  );
}
