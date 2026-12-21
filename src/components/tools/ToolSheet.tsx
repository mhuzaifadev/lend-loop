"use client";

import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DateRangePicker } from "@/components/loans/DateRangePicker";
import { LoanDialogs, type LoanDialogKind } from "@/components/loans/LoanDialogs";
import { LoanStatusPill } from "@/components/loans/LoanStatusPill";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import { CATEGORY_META, CONDITION_META } from "@/lib/categories";
import { convexErrorMessage } from "@/lib/convex-error";
import {
  firstNameOf,
  formatWeekdayDate,
  inclusiveDayCount,
} from "@/lib/dates";
import { CategoryTile } from "./CategoryTile";
import { OwnerAvatar } from "./OwnerAvatar";
import { StatusPill } from "./StatusPill";
import { TrustedBadge } from "./TrustedBadge";

export function ToolSheet({
  toolId,
  onClose,
}: {
  toolId: Id<"tools"> | null;
  onClose: () => void;
}) {
  const isTabletUp = useMediaQuery("(min-width: 744px)");

  return (
    <Sheet open={Boolean(toolId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={isTabletUp ? "right" : "bottom"}
        className={
          isTabletUp
            ? "top-3 right-3 bottom-3 flex h-auto w-[460px] max-w-[calc(100%-24px)] flex-col gap-0 rounded-[28px] border-0 p-0 sm:max-w-[460px]"
            : "flex max-h-[94%] flex-col gap-0 rounded-t-3xl p-0"
        }
      >
        {toolId ? (
          <ToolSheetBody key={toolId} toolId={toolId} onClose={onClose} />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

function ToolSheetBody({
  toolId,
  onClose,
}: {
  toolId: Id<"tools">;
  onClose: () => void;
}) {
  const isReady = useStoreUserReady();
  const router = useRouter();
  const tool = useQuery(
    api.tools.get,
    isReady ? { toolId } : "skip",
  );
  const openLoanId = tool?.myOpenRequest?.loanId;
  const openLoan = useQuery(
    api.loans.get,
    isReady && openLoanId ? { loanId: openLoanId } : "skip",
  );
  const request = useMutation(api.loans.request);
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [sentLoanId, setSentLoanId] = useState<Id<"loans"> | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<LoanDialogKind>(null);
  const sentLoan = useQuery(
    api.loans.get,
    isReady && sentLoanId ? { loanId: sentLoanId } : "skip",
  );
  const shownLoan = sentLoan ?? openLoan;
  const days =
    startDate && endDate ? inclusiveDayCount(startDate, endDate) : 0;
  const firstName = tool ? firstNameOf(tool.owner.displayName) : "";

  async function sendRequest() {
    if (!toolId || !startDate || !endDate || busy) {
      return;
    }
    setBusy(true);
    try {
      const loanId = await request({
        toolId,
        startDate,
        endDate,
        note: note.trim() || undefined,
      });
      setSentLoanId(loanId);
      toast.success(`Request sent to ${firstName}.`);
    } catch (error) {
      toast.error(convexErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const showForm =
    Boolean(tool) &&
    !tool?.owner.isMe &&
    !tool?.myOpenRequest &&
    !sentLoanId;
  const showExisting = Boolean(shownLoan) && !tool?.owner.isMe;

  return (
    <>
          <SheetHeader className="border-b border-line-2 px-5 py-4">
            <p className="text-[13px] text-muted">
              {tool ? CATEGORY_META[tool.category].label : "Tool"}
            </p>
            <SheetTitle className="sr-only">
              {tool?.name ?? "Tool details"}
            </SheetTitle>
            <SheetDescription className="sr-only">
              Listing details
            </SheetDescription>
          </SheetHeader>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
            {tool === undefined ? (
              <p className="text-muted">Loading listing…</p>
            ) : (
              <>
                <div className="mb-4 flex items-center gap-4">
                  <CategoryTile category={tool.category} size="xl" />
                  <div className="min-w-0">
                    <h2 className="text-2xl font-semibold tracking-[-0.025em]">
                      {tool.name}
                    </h2>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <StatusPill
                        state={tool.availability.state}
                        backOn={tool.availability.backOn}
                      />
                      <span className="inline-flex h-[26px] items-center rounded-full bg-done-bg px-2.5 text-[12.5px] font-semibold text-done">
                        {CONDITION_META[tool.condition].label}
                      </span>
                    </div>
                  </div>
                </div>
                <p className="mb-4 text-ink-2">{tool.description}</p>
                <div className="mb-5 flex items-center gap-3 rounded-2xl bg-sunken px-3.5 py-3">
                  {tool.owner.isMe ? (
                    <span className="text-[13px] font-[550]">
                      This is your listing
                    </span>
                  ) : (
                    <>
                      <OwnerAvatar name={tool.owner.displayName} />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">
                          {tool.owner.displayName}
                        </div>
                        <div className="text-[13px] text-muted">
                          Lender on your street
                        </div>
                      </div>
                      {tool.owner.isTrustedLender ? <TrustedBadge /> : null}
                    </>
                  )}
                </div>

                {tool.owner.isMe ? (
                  <p className="text-muted">
                    Requests for this tool show up under Lending.
                  </p>
                ) : showExisting && shownLoan ? (
                  <div className="rounded-[20px] bg-sunken p-[18px]">
                    <div className="mb-2.5 flex items-center justify-between gap-2.5">
                      <b>
                        {sentLoanId
                          ? `Request sent to ${firstName}`
                          : "Your request"}
                      </b>
                      <LoanStatusPill displayState={shownLoan.displayState} />
                    </div>
                    <div className="font-[550]">
                      {formatWeekdayDate(shownLoan.startDate)} to{" "}
                      {formatWeekdayDate(shownLoan.endDate)}
                    </div>
                    <p className="mt-1.5 text-[13px] text-muted">
                      {shownLoan.status === "requested"
                        ? `${firstName} gets an email and can approve or decline. You'll get an email when they reply.`
                        : shownLoan.handoffNote
                          ? `Pickup: ${shownLoan.handoffNote}`
                          : "Pickup details will show here once they're added."}
                    </p>
                  </div>
                ) : showForm ? (
                  <>
                    <h3 className="mb-3 text-base font-semibold">
                      When do you need it?
                    </h3>
                    <DateRangePicker
                      upcoming={tool.upcoming}
                      startDate={startDate}
                      endDate={endDate}
                      onChange={(next) => {
                        setStartDate(next.startDate);
                        setEndDate(next.endDate);
                      }}
                    />
                    <label
                      className="mt-5 mb-1.5 block text-sm font-[550]"
                      htmlFor="request-note"
                    >
                      Note for {firstName}{" "}
                      <span className="font-[450] text-muted">(optional)</span>
                    </label>
                    <Textarea
                      id="request-note"
                      maxLength={280}
                      value={note}
                      placeholder={`What's it for? Anything ${firstName} should know?`}
                      className="min-h-[84px] rounded-[14px]"
                      onChange={(event) => setNote(event.target.value)}
                    />
                  </>
                ) : null}
              </>
            )}
          </div>
          {tool ? (
            <div className="border-t border-line-2 px-5 py-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
              {tool.owner.isMe ? (
                <div className="flex gap-2.5">
                  <Link
                    href={`/lending/${tool.id}/edit`}
                    className="inline-flex h-[50px] flex-1 items-center justify-center rounded-full border border-line bg-surface text-sm font-[550]"
                  >
                    Edit listing
                  </Link>
                  <Link
                    href="/lending?tab=incoming"
                    className="inline-flex h-[50px] flex-1 items-center justify-center rounded-full bg-ink text-sm font-[550] text-white"
                  >
                    See requests
                  </Link>
                </div>
              ) : showExisting && shownLoan ? (
                <div className="flex gap-2.5">
                  {shownLoan.status === "requested" ? (
                    <button
                      type="button"
                      className="inline-flex h-[50px] flex-1 items-center justify-center rounded-full bg-bad-bg text-sm font-[550] text-bad"
                      onClick={() => setDialog("cancel")}
                    >
                      Cancel request
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="inline-flex h-[50px] flex-1 items-center justify-center rounded-full bg-ink text-sm font-[550] text-white"
                    onClick={() => {
                      onClose();
                      router.push(`/loans/${shownLoan.id}`);
                    }}
                  >
                    View request
                  </button>
                </div>
              ) : showForm ? (
                <>
                  <button
                    type="button"
                    disabled={!startDate || !endDate || busy}
                    className="inline-flex h-[50px] w-full items-center justify-center rounded-full bg-ink text-sm font-[550] text-white disabled:opacity-45"
                    onClick={() => {
                      void sendRequest();
                    }}
                  >
                    {startDate && endDate
                      ? `Send request for ${days} ${days === 1 ? "day" : "days"}`
                      : "Pick your dates"}
                  </button>
                  <p className="mt-2.5 text-center text-[13px] text-muted">
                    {firstName} gets an email. Your email stays private.
                  </p>
                </>
              ) : null}
            </div>
          ) : null}
      <LoanDialogs
        loan={shownLoan ?? null}
        kind={dialog}
        onClose={() => {
          setDialog(null);
          setSentLoanId(null);
        }}
      />
    </>
  );
}
