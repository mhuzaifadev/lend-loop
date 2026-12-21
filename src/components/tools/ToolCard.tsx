"use client";

import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import { CATEGORY_META, CONDITION_META } from "@/lib/categories";
import { formatDateRange } from "@/lib/dates";
import { CategoryTile } from "./CategoryTile";
import { OwnerAvatar } from "./OwnerAvatar";
import { availabilityState, StatusPill } from "./StatusPill";
import { TrustedBadge } from "./TrustedBadge";

export type ToolCardData = FunctionReturnType<typeof api.tools.list>["page"][number];

export function ToolCard({
  tool,
  askedRange,
  onOpen,
}: {
  tool: ToolCardData;
  askedRange?: { startDate: string; endDate: string };
  onOpen: (toolId: ToolCardData["id"]) => void;
}) {
  const state = availabilityState(tool.availability);
  const out = state !== "available";
  return (
    <button
      type="button"
      onClick={() => onOpen(tool.id)}
      className="flex min-h-[212px] flex-col gap-3.5 rounded-[20px] border border-transparent bg-surface p-[18px] text-left transition-[border-color,box-shadow] hover:border-line hover:shadow-[0_1px_2px_rgba(11,11,12,.04),0_12px_32px_-12px_rgba(11,11,12,.18)]"
    >
      <div className="flex items-start justify-between gap-2">
        <CategoryTile category={tool.category} size="lg" muted={out} />
        <StatusPill
          state={tool.availability.state}
          backOn={tool.availability.backOn}
        />
      </div>
      <div>
        <div className="text-[17px] leading-[1.25] font-semibold tracking-[-0.015em]">
          {tool.name}
        </div>
        <div className="mt-0.5 text-[13px] text-muted">
          {CATEGORY_META[tool.category].label},{" "}
          {CONDITION_META[tool.condition].label.toLowerCase()} condition
        </div>
        {askedRange ? (
          <div className="mt-2 text-[13px] font-semibold text-loan">
            You asked for {formatDateRange(askedRange.startDate, askedRange.endDate)}
          </div>
        ) : null}
      </div>
      <div className="mt-auto flex min-w-0 items-center gap-2 border-t border-line-2 pt-3.5 text-[13.5px]">
        {tool.owner.isMe ? (
          <span className="truncate text-muted">Your listing</span>
        ) : (
          <>
            <OwnerAvatar name={tool.owner.displayName} size="sm" />
            <span className="truncate">{tool.owner.displayName}</span>
            {tool.owner.isTrustedLender ? <TrustedBadge iconOnly /> : null}
          </>
        )}
      </div>
    </button>
  );
}
