"use client";

import { cn } from "@/lib/utils";

export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ id: T; label: string; short?: string; count?: number }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="mb-4 flex gap-1 overflow-x-auto rounded-full bg-surface p-1"
    >
      {tabs.map((tab) => {
        const selected = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-[550]",
              selected ? "bg-ink text-white" : "text-ink-2",
            )}
            onClick={() => onChange(tab.id)}
          >
            <span className="min-[744px]:hidden">{tab.short ?? tab.label}</span>
            <span className="hidden min-[744px]:inline">{tab.label}</span>
            {tab.count ? (
              <span
                className={cn(
                  "grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold",
                  selected ? "bg-white/15 text-white" : "bg-sunken text-ink-2",
                )}
              >
                {tab.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
