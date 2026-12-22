import { Mail, RotateCcw, TriangleAlert, User } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import { APP_TIMEZONE, formatRelativeTime, formatShortDate, todayIso } from "@/lib/dates";

type Activity = NonNullable<
  FunctionReturnType<typeof api.loans.get>
>["activity"][number];

function formatActivityTime(at: number): string {
  const day = todayIso(APP_TIMEZONE, at);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(at);
  return `${formatShortDate(day)}, ${time}`;
}

export function ActivityTimeline({ items }: { items: Activity[] }) {
  return (
    <ol className="space-y-4">
      {items.map((item, index) => {
        const automatic = item.kind === "notification" || item.kind === "reminder";
        const Icon =
          item.tone === "danger"
            ? TriangleAlert
            : item.tone === "warning"
              ? RotateCcw
              : automatic
                ? Mail
                : User;
        const tone =
          item.tone === "danger"
            ? "bg-bad-bg text-bad"
            : item.tone === "warning"
              ? "bg-wait-bg text-wait"
              : automatic
                ? "bg-ok-bg text-ok"
                : "bg-sunken text-ink";
        return (
          <li key={`${item.at}-${index}`} className="flex gap-3">
            <span
              className={`grid size-8 shrink-0 place-items-center rounded-full ${tone}`}
            >
              <Icon className="size-3.5" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-sm font-[550]">
                {item.label}
                {automatic ? (
                  <span className="inline-flex h-5 items-center rounded-full bg-sunken px-2 text-[11px] font-semibold text-muted">
                    Automatic
                  </span>
                ) : null}
              </div>
              <div className="text-[13px] text-muted">
                {automatic ? formatRelativeTime(item.at) : formatActivityTime(item.at)}
              </div>
              {item.hint ? (
                <p className="mt-1 text-[13px] text-ink-2">{item.hint}</p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
