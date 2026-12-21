import { compareIsoDates, todayIso } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { LoanCard } from "@/lib/loan-ui";

export function LoanProgress({ loan }: { loan: LoanCard }) {
  const today = todayIso();
  const steps = [
    "Requested",
    loan.status === "declined"
      ? "Declined"
      : loan.status === "cancelled"
        ? "Cancelled"
        : "Approved",
    "With borrower",
    "Returned",
  ];

  function stepState(index: number): "done" | "now" | "bad" | "" {
    if (loan.status === "declined" || loan.status === "cancelled") {
      return index === 0 ? "done" : index === 1 ? "bad" : "";
    }
    const reached =
      loan.status === "requested"
        ? 0
        : loan.status === "approved"
          ? compareIsoDates(loan.startDate, today) <= 0
            ? 2
            : 1
          : 3;
    if (
      loan.status === "approved" &&
      compareIsoDates(loan.endDate, today) < 0 &&
      index === 2
    ) {
      return "bad";
    }
    if (index < reached) {
      return "done";
    }
    if (index === reached) {
      return loan.status === "returned" ? "done" : "now";
    }
    return "";
  }

  return (
    <div className="grid grid-cols-4 gap-2" aria-label="Progress">
      {steps.map((label, index) => {
        const state = stepState(index);
        return (
          <div key={label}>
            <div
              className={cn(
                "h-1.5 rounded-full bg-line",
                state === "done" && "bg-ink",
                state === "now" && "bg-ink/40",
                state === "bad" && "bg-bad",
              )}
            />
            <div
              className={cn(
                "mt-2 text-[12px] text-muted",
                (state === "done" || state === "now") && "font-semibold text-ink",
                state === "bad" && "font-semibold text-bad",
              )}
            >
              {label}
            </div>
          </div>
        );
      })}
    </div>
  );
}
