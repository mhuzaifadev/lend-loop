import {
  Calendar,
  Check,
  Clock,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export function LoanStatusPill({ displayState }: { displayState: string }) {
  const overdue = displayState.startsWith("Overdue");
  const waiting = displayState === "Waiting for reply";
  const done =
    displayState === "Returned" ||
    displayState === "Declined" ||
    displayState === "Cancelled";

  const tone = overdue
    ? "bg-bad-bg text-bad"
    : waiting
      ? "bg-wait-bg text-wait"
      : done
        ? "bg-done-bg text-done"
        : "bg-loan-bg text-loan";

  const Icon = overdue
    ? TriangleAlert
    : waiting
      ? Clock
      : displayState === "Returned"
        ? Check
        : done
          ? X
          : displayState === "On loan"
            ? Clock
            : Calendar;

  return (
    <span
      className={cn(
        "inline-flex h-[26px] items-center gap-1 rounded-full pr-2.5 pl-2 text-[12.5px] font-semibold whitespace-nowrap",
        tone,
      )}
    >
      <Icon className="size-3.5" strokeWidth={2.2} />
      {displayState}
    </span>
  );
}
