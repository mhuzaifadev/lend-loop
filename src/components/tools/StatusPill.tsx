import {
  Calendar,
  Check,
  Clock,
  TriangleAlert,
  X,
} from "lucide-react";
import { formatShortDate, isOverdue } from "@/lib/dates";
import { cn } from "@/lib/utils";

export type PillState =
  | "available"
  | "on_loan"
  | "overdue"
  | "waiting"
  | "removed";

export function availabilityState(args: {
  state: "available" | "on_loan" | "overdue";
  backOn?: string;
}): "available" | "on_loan" | "overdue" {
  if (args.state === "available") {
    return "available";
  }
  if (args.state === "overdue" || isOverdue(args.backOn)) {
    return "overdue";
  }
  return "on_loan";
}

export function StatusPill({
  state,
  backOn,
  label,
}: {
  state: PillState;
  backOn?: string;
  label?: string;
}) {
  const resolved =
    state === "on_loan" || state === "overdue"
      ? availabilityState({ state, backOn })
      : state;

  const text =
    label ??
    (resolved === "available"
      ? "Available"
      : resolved === "overdue"
        ? "Overdue"
        : resolved === "on_loan"
          ? backOn
            ? `Back ${formatShortDate(backOn)}`
            : "On loan"
          : resolved === "waiting"
            ? "Waiting for reply"
            : "Removed");

  const tone =
    resolved === "available"
      ? "bg-ok-bg text-ok"
      : resolved === "waiting"
        ? "bg-wait-bg text-wait"
        : resolved === "overdue"
          ? "bg-bad-bg text-bad"
          : resolved === "removed"
            ? "bg-done-bg text-done"
            : "bg-loan-bg text-loan";

  const Icon =
    resolved === "available"
      ? Check
      : resolved === "waiting"
        ? Clock
        : resolved === "overdue"
          ? TriangleAlert
          : resolved === "removed"
            ? X
            : Calendar;

  return (
    <span
      className={cn(
        "inline-flex h-[26px] items-center gap-1 rounded-full pr-2.5 pl-2 text-[12.5px] font-semibold whitespace-nowrap",
        tone,
      )}
    >
      <Icon className="size-3.5" strokeWidth={2.2} />
      {text}
    </span>
  );
}
