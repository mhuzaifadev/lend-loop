"use client";

import {
  CookingPot,
  Drill,
  Hammer,
  Package,
  Shovel,
  SprayCan,
  Tent,
} from "lucide-react";
import { CATEGORIES, CATEGORY_META, type Category } from "@/lib/categories";
import { cn } from "@/lib/utils";
import { LadderIcon } from "./LadderIcon";

function ChipIcon({ category }: { category: Category }) {
  switch (category) {
    case "power_tools":
      return <Drill size={15} />;
    case "hand_tools":
      return <Hammer size={15} />;
    case "garden":
      return <Shovel size={15} />;
    case "kitchen":
      return <CookingPot size={15} />;
    case "camping":
      return <Tent size={15} />;
    case "cleaning":
      return <SprayCan size={15} />;
    case "ladders":
      return <LadderIcon size={15} />;
    case "other":
      return <Package size={15} />;
    default: {
      const exhaustive: never = category;
      return exhaustive;
    }
  }
}

export function CategoryChips({
  value,
  counts,
  onChange,
  hideEmpty = false,
}: {
  value: Category | "all";
  counts: { all: number } & Partial<Record<Category, number>>;
  onChange: (value: Category | "all") => void;
  hideEmpty?: boolean;
}) {
  return (
    <div
      className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label="Filter by category"
    >
      <button
        type="button"
        className={cn(
          "inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-[550]",
          value === "all"
            ? "border-ink bg-ink text-white"
            : "border-line bg-surface",
        )}
        aria-pressed={value === "all"}
        onClick={() => onChange("all")}
      >
        All <span className="ml-1.5 text-faint">{counts.all}</span>
      </button>
      {CATEGORIES.map((category) => {
        const count = counts[category] ?? 0;
        if (hideEmpty && count === 0) {
          return null;
        }
        const pressed = value === category;
        const meta = CATEGORY_META[category];
        return (
          <button
            key={category}
            type="button"
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 rounded-full border py-0 pr-3.5 pl-2.5 text-sm font-[550]",
              pressed
                ? "border-ink bg-ink text-white"
                : "border-line bg-surface",
            )}
            aria-pressed={pressed}
            onClick={() => onChange(category)}
          >
            <span
              className="grid size-6 place-items-center rounded-lg"
              style={
                pressed
                  ? { background: "rgba(255,255,255,.14)", color: "#fff" }
                  : { background: meta.bg, color: meta.fg }
              }
            >
              <ChipIcon category={category} />
            </span>
            {meta.label} <span className="text-faint">{count}</span>
          </button>
        );
      })}
    </div>
  );
}
