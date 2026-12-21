"use client";

import { CategoryTile } from "./CategoryTile";
import { availabilityState, StatusPill } from "./StatusPill";
import type { ToolCardData } from "./ToolCard";

export function ToolRow({
  tool,
  onOpen,
}: {
  tool: ToolCardData;
  onOpen: (toolId: ToolCardData["id"]) => void;
}) {
  const state = availabilityState(tool.availability);
  const out = state !== "available";
  const meta = tool.owner.isMe
    ? "Your listing"
    : `${tool.owner.displayName}${tool.owner.isTrustedLender ? ", Trusted Lender" : ""}`;

  return (
    <button
      type="button"
      onClick={() => onOpen(tool.id)}
      className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-t border-line-2 bg-transparent px-3.5 py-3 text-left first:border-t-0"
    >
      <CategoryTile category={tool.category} size="md" muted={out} />
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold">{tool.name}</span>
        <span className="mt-0.5 block truncate text-[13px] text-muted">{meta}</span>
      </span>
      <StatusPill
        state={tool.availability.state}
        backOn={tool.availability.backOn}
      />
    </button>
  );
}
