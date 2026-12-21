"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import { CATEGORY_META, CONDITION_META } from "@/lib/categories";
import { CategoryTile } from "./CategoryTile";
import { OwnerAvatar } from "./OwnerAvatar";
import { StatusPill } from "./StatusPill";
import { TrustedBadge } from "./TrustedBadge";

export function ToolSheet({
  toolId,
  onClose,
}: {
  toolId: Id<"tools"> | null;
  onClose: () => void;
}) {
  const isTabletUp = useMediaQuery("(min-width: 744px)");
  const isReady = useStoreUserReady();
  const tool = useQuery(
    api.tools.get,
    isReady && toolId ? { toolId } : "skip",
  );

  return (
    <Sheet open={Boolean(toolId)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side={isTabletUp ? "right" : "bottom"}
        className={
          isTabletUp
            ? "top-3 right-3 bottom-3 h-auto w-[460px] max-w-[calc(100%-24px)] rounded-[28px] border-0 p-0 sm:max-w-[460px]"
            : "max-h-[94%] rounded-t-3xl p-0"
        }
      >
        <SheetHeader className="border-b border-line-2 px-5 py-4">
          <p className="text-[13px] text-muted">
            {tool ? CATEGORY_META[tool.category].label : "Tool"}
          </p>
          <SheetTitle className="sr-only">
            {tool?.name ?? "Tool details"}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Listing details
          </SheetDescription>
        </SheetHeader>
        <div className="overflow-y-auto px-5 py-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
          {!toolId ? null : tool === undefined ? (
            <p className="text-muted">Loading listing…</p>
          ) : (
            <>
              <div className="mb-4 flex items-center gap-4">
                <CategoryTile category={tool.category} size="xl" />
                <div className="min-w-0">
                  <h2 className="text-2xl font-semibold tracking-[-0.025em]">
                    {tool.name}
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <StatusPill
                      state={tool.availability.state}
                      backOn={tool.availability.backOn}
                    />
                    <span className="inline-flex h-[26px] items-center rounded-full bg-done-bg px-2.5 text-[12.5px] font-semibold text-done">
                      {CONDITION_META[tool.condition].label}
                    </span>
                  </div>
                </div>
              </div>
              <p className="mb-4 text-ink-2">{tool.description}</p>
              <div className="mb-5 flex items-center gap-3 rounded-2xl bg-sunken px-3.5 py-3">
                {tool.owner.isMe ? (
                  <span className="text-[13px] font-[550]">This is your listing</span>
                ) : (
                  <>
                    <OwnerAvatar name={tool.owner.displayName} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold">{tool.owner.displayName}</div>
                      <div className="text-[13px] text-muted">Lender on your street</div>
                    </div>
                    {tool.owner.isTrustedLender ? <TrustedBadge /> : null}
                  </>
                )}
              </div>
              {tool.owner.isMe ? (
                <Link
                  href={`/lending/${tool.id}/edit`}
                  className="inline-flex h-11 w-full items-center justify-center rounded-full border border-line bg-surface text-sm font-[550]"
                >
                  Edit listing
                </Link>
              ) : null}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
