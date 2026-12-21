"use client";

import { useMutation } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { ConfirmDialog } from "@/components/shell/ConfirmDialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { convexErrorMessage } from "@/lib/convex-error";
import { firstNameOf, formatWeekdayDate } from "@/lib/dates";

type Loan = NonNullable<FunctionReturnType<typeof api.loans.get>>;

export type LoanDialogKind = "approve" | "decline" | "return" | "cancel" | null;

export function LoanDialogs({
  loan,
  kind,
  onClose,
  overlapNote,
}: {
  loan: Loan | null;
  kind: LoanDialogKind;
  onClose: () => void;
  overlapNote?: string;
}) {
  const approve = useMutation(api.loans.approve);
  const decline = useMutation(api.loans.decline);
  const markReturned = useMutation(api.loans.markReturned);
  const cancel = useMutation(api.loans.cancel);
  const [handoffNote, setHandoffNote] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  if (!loan || !kind) {
    return null;
  }

  const borrower = firstNameOf(loan.borrower.displayName);
  const owner = firstNameOf(loan.owner.displayName);
  const tool = loan.toolName.toLowerCase();

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
      setHandoffNote("");
      setReason("");
      onClose();
    } catch (error) {
      toast.error(convexErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  if (kind === "approve") {
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => !open && onClose()}
        title={`Lend your ${tool} to ${borrower}?`}
        description={`${formatWeekdayDate(loan.startDate)} to ${formatWeekdayDate(loan.endDate)}.${overlapNote ? ` ${overlapNote}` : ""}`}
        confirmLabel="Approve"
        onConfirm={() => {
          if (busy) {
            return;
          }
          void run(
            () =>
              approve({
                loanId: loan.id,
                handoffNote: handoffNote.trim() || undefined,
              }),
            `Approved. ${borrower} will get an email.`,
          );
        }}
      >
        <label className="mt-4 block text-sm font-[550]" htmlFor="handoff-note">
          Pickup details for {borrower}
        </label>
        <Input
          id="handoff-note"
          maxLength={200}
          value={handoffNote}
          placeholder="e.g. Porch bench, after 6 pm"
          className="mt-1.5 h-11 rounded-[14px]"
          onChange={(event) => setHandoffNote(event.target.value)}
        />
        <p className="mt-1.5 text-[13px] text-muted">
          Only {borrower} sees this, so you don&apos;t need to share your number.
        </p>
      </ConfirmDialog>
    );
  }

  if (kind === "decline") {
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => !open && onClose()}
        title={`Decline ${borrower}'s request?`}
        confirmLabel="Decline"
        onConfirm={() => {
          if (busy) {
            return;
          }
          void run(
            () =>
              decline({
                loanId: loan.id,
                reason: reason.trim() || undefined,
              }),
            `Declined. ${borrower} will get an email.`,
          );
        }}
      >
        <label className="mt-4 block text-sm font-[550]" htmlFor="decline-reason">
          Reason <span className="font-[450] text-muted">(optional, {borrower} will see it)</span>
        </label>
        <Textarea
          id="decline-reason"
          maxLength={200}
          value={reason}
          placeholder="e.g. I need it myself that weekend"
          className="mt-1.5 min-h-[84px] rounded-[14px]"
          onChange={(event) => setReason(event.target.value)}
        />
      </ConfirmDialog>
    );
  }

  if (kind === "return") {
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => !open && onClose()}
        title={`Is the ${tool} back with you?`}
        description={`This closes the loan and puts the tool back on the board. ${borrower} gets a receipt by email.`}
        confirmLabel="It's back"
        onConfirm={() => {
          if (busy) {
            return;
          }
          void run(() => markReturned({ loanId: loan.id }), "It's back.");
        }}
      />
    );
  }

  const cancelLabel = loan.status === "requested" ? "Cancel request" : "Cancel loan";
  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={loan.status === "requested" ? "Cancel this request?" : "Cancel this loan?"}
      description={`${owner} gets an email saying you no longer need it.`}
      confirmLabel={cancelLabel}
      destructive
      onConfirm={() => {
        if (busy) {
          return;
        }
        void run(
          () => cancel({ loanId: loan.id }),
          loan.status === "requested" ? "Request cancelled." : "Loan cancelled.",
        );
      }}
    />
  );
}
