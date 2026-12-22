import { RotateCcw, TriangleAlert, Zap } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import { formatRelativeTime } from "@/lib/dates";

type Activity = NonNullable<
  FunctionReturnType<typeof api.loans.get>
>["activity"][number];

export function AutomationChip({
  item,
  nowMs,
}: {
  item: Activity;
  nowMs?: number;
}) {
  const Icon =
    item.state === "retrying"
      ? RotateCcw
      : item.state === "failed" || item.state === "unconfirmed"
        ? TriangleAlert
        : Zap;
  const tone =
    item.tone === "danger"
      ? "bg-bad-bg text-bad"
      : item.tone === "warning"
        ? "bg-wait-bg text-wait"
        : item.tone === "success"
          ? "bg-ok-bg text-ok"
          : "bg-sunken text-muted";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold ${tone}`}
    >
      <Icon className="size-3" strokeWidth={2.2} />
      {item.label} {formatRelativeTime(item.at, nowMs)}
    </span>
  );
}
