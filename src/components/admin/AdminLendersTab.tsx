"use client";

import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import { ConfirmDialog } from "@/components/shell/ConfirmDialog";
import { EmptyState } from "@/components/shell/EmptyState";
import { OwnerAvatar } from "@/components/tools/OwnerAvatar";
import { TrustedBadge } from "@/components/tools/TrustedBadge";
import { convexErrorMessage } from "@/lib/convex-error";
import type { AdminLenderRow } from "@/lib/admin-ui";
import { cn } from "@/lib/utils";

export function AdminLendersTab() {
  const lenders = useQuery(api.admin.listLenders, {});
  const setTrustedLender = useMutation(api.admin.setTrustedLender);
  const [pending, setPending] = useState<AdminLenderRow | null>(null);

  async function confirmTrust() {
    if (!pending) {
      return;
    }
    const next = !pending.isTrustedLender;
    try {
      await setTrustedLender({ userId: pending.userId, trusted: next });
      toast.success(
        next
          ? `${pending.displayName} is now a Trusted Lender`
          : `Badge removed from ${pending.displayName}`,
      );
      setPending(null);
    } catch (error) {
      toast.error(convexErrorMessage(error, "Could not update that badge."));
    }
  }

  if (lenders === undefined) {
    return (
      <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
        Loading lenders…
      </div>
    );
  }

  if (lenders.length === 0) {
    return (
      <EmptyState
        title="No lenders yet"
        description="Neighbors who list a tool will show up here."
      />
    );
  }

  const turningOn = pending ? !pending.isTrustedLender : false;

  return (
    <>
      <div className="overflow-hidden rounded-[20px] bg-surface">
        <div className="hidden grid-cols-[minmax(0,1.4fr)_auto_auto_minmax(0,1fr)_auto] gap-3 border-b border-line-2 px-4 py-3 text-[12.5px] font-[550] text-muted min-[744px]:grid">
          <span>Lender</span>
          <span>Listings</span>
          <span className="max-[1179px]:hidden">Completed loans</span>
          <span>Badge</span>
          <span>Trusted Lender</span>
        </div>
        {lenders.map((lender) => (
          <div
            key={lender.userId}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-line-2 px-4 py-3 first:border-t-0 min-[744px]:grid-cols-[minmax(0,1.4fr)_auto_auto_minmax(0,1fr)_auto] min-[744px]:first:border-t"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <OwnerAvatar name={lender.displayName} size="sm" />
              <div className="min-w-0">
                <div className="truncate font-semibold">{lender.displayName}</div>
                <div className="mt-0.5 text-[13px] text-muted min-[744px]:hidden">
                  {lender.activeListings} listings
                </div>
              </div>
            </div>
            <span className="hidden text-sm min-[744px]:block">
              {lender.activeListings}
            </span>
            <span className="hidden text-sm min-[1180px]:block">
              {lender.completedLoans}
            </span>
            <span className="hidden min-[744px]:block">
              {lender.isTrustedLender ? (
                <TrustedBadge />
              ) : (
                <span className="text-sm text-muted">None</span>
              )}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={lender.isTrustedLender}
              aria-label={`Trusted Lender for ${lender.displayName}`}
              className={cn(
                "relative h-7 w-12 rounded-full transition-colors",
                lender.isTrustedLender ? "bg-ink" : "bg-line",
              )}
              onClick={() => setPending(lender)}
            >
              <span
                className={cn(
                  "absolute top-0.5 size-6 rounded-full bg-white transition-[left]",
                  lender.isTrustedLender ? "left-[22px]" : "left-0.5",
                )}
              />
            </button>
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
          }
        }}
        title={
          pending
            ? turningOn
              ? `Mark ${pending.displayName} as a Trusted Lender?`
              : `Remove the badge from ${pending.displayName}?`
            : "Trusted Lender"
        }
        description={
          turningOn
            ? "The badge shows next to their name on every tool they list."
            : "The badge disappears from their tools."
        }
        confirmLabel={turningOn ? "Mark as trusted" : "Remove badge"}
        onConfirm={() => {
          void confirmTrust();
        }}
      />
    </>
  );
}
