"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import { ConfirmDialog } from "@/components/shell/ConfirmDialog";
import { EmptyState } from "@/components/shell/EmptyState";
import { StatusPill } from "@/components/tools/StatusPill";
import { Input } from "@/components/ui/input";
import { CATEGORY_META } from "@/lib/categories";
import { convexErrorMessage } from "@/lib/convex-error";
import type { AdminToolRow } from "@/lib/admin-ui";

export function AdminListingsTab() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.listTools,
    {},
    { initialNumItems: 24 },
  );
  const removeTool = useMutation(api.admin.removeTool);
  const [pending, setPending] = useState<AdminToolRow | null>(null);
  const [reason, setReason] = useState("");

  async function confirmRemove() {
    if (!pending) {
      return;
    }
    const trimmed = reason.trim();
    if (!trimmed) {
      toast.error("Add a reason. The owner will see it.");
      return;
    }
    try {
      await removeTool({ toolId: pending.id, reason: trimmed });
      toast.success("Listing removed");
      setPending(null);
      setReason("");
    } catch (error) {
      toast.error(convexErrorMessage(error, "Could not remove that listing."));
    }
  }

  if (status === "LoadingFirstPage") {
    return (
      <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
        Loading listings…
      </div>
    );
  }

  if (results.length === 0) {
    return (
      <EmptyState
        title="No listings yet"
        description="Tools neighbors list will show up here."
      />
    );
  }

  return (
    <>
      <div className="overflow-hidden rounded-[20px] bg-surface">
        <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto_auto] gap-3 border-b border-line-2 px-4 py-3 text-[12.5px] font-[550] text-muted min-[744px]:grid">
          <span>Tool</span>
          <span>Lender</span>
          <span className="max-[1179px]:hidden">Category</span>
          <span>Status</span>
          <span />
        </div>
        {results.map((tool) => (
          <div
            key={tool.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-line-2 px-4 py-3 first:border-t-0 min-[744px]:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto_auto] min-[744px]:first:border-t"
          >
            <div className="min-w-0">
              <div className="truncate font-semibold">{tool.name}</div>
              <div className="mt-0.5 truncate text-[13px] text-muted min-[744px]:hidden">
                {tool.owner.displayName}
              </div>
            </div>
            <span className="hidden truncate text-sm min-[744px]:block">
              {tool.owner.displayName}
            </span>
            <span className="hidden truncate text-sm text-muted min-[1180px]:block">
              {CATEGORY_META[tool.category].label}
            </span>
            <span className="hidden min-[744px]:block">
              {tool.status === "removed" ? (
                <StatusPill state="removed" />
              ) : (
                <StatusPill state="available" label="Listed" />
              )}
            </span>
            {tool.status === "active" ? (
              <button
                type="button"
                className="inline-flex h-9 items-center rounded-full px-3 text-sm font-[550] text-bad"
                onClick={() => {
                  setPending(tool);
                  setReason("");
                }}
              >
                Remove
              </button>
            ) : (
              <span className="max-w-[140px] truncate text-[13px] text-muted">
                {tool.removedReason}
              </span>
            )}
          </div>
        ))}
      </div>

      {status === "CanLoadMore" ? (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            className="inline-flex h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-[550]"
            onClick={() => loadMore(24)}
          >
            Load more
          </button>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
            setReason("");
          }
        }}
        title={pending ? `Remove ${pending.name.toLowerCase()}?` : "Remove listing?"}
        description={
          pending
            ? `${pending.owner.displayName.split(" ")[0]} will see the reason.`
            : undefined
        }
        confirmLabel="Remove listing"
        destructive
        onConfirm={() => {
          void confirmRemove();
        }}
      >
        <label className="mt-4 block text-sm font-[550]" htmlFor="admin-remove-reason">
          Reason
        </label>
        <Input
          id="admin-remove-reason"
          className="mt-1.5 h-11 rounded-[14px]"
          value={reason}
          maxLength={200}
          placeholder="e.g. Duplicate listing"
          onChange={(event) => setReason(event.target.value)}
        />
      </ConfirmDialog>
    </>
  );
}
