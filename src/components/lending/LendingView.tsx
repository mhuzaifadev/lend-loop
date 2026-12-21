"use client";

import { useMutation, useQuery } from "convex/react";
import { Package, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { ConfirmDialog } from "@/components/shell/ConfirmDialog";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";
import { CategoryTile } from "@/components/tools/CategoryTile";
import { StatusPill } from "@/components/tools/StatusPill";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import { CATEGORY_META, CONDITION_META } from "@/lib/categories";
import { convexErrorMessage } from "@/lib/convex-error";
import { cn } from "@/lib/utils";

const TABS = [
  { id: "incoming", label: "Incoming requests", short: "Requests" },
  { id: "listings", label: "My listings", short: "Listings" },
  { id: "lent", label: "Lent out", short: "Lent out" },
  { id: "history", label: "History", short: "History" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string | null): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function LendingView() {
  const isReady = useStoreUserReady();
  const listings = useQuery(api.tools.mine, isReady ? {} : "skip");
  const remove = useMutation(api.tools.remove);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: TabId = isTab(tabParam) ? tabParam : "listings";
  const [pendingDelete, setPendingDelete] = useState<Id<"tools"> | null>(null);

  function setTab(next: TabId) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "listings") {
      params.delete("tab");
    } else {
      params.set("tab", next);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  async function confirmDelete() {
    if (!pendingDelete) {
      return;
    }
    try {
      await remove({ toolId: pendingDelete });
      toast.success("Listing deleted");
    } catch (error) {
      toast.error(convexErrorMessage(error, "You can delete it once it's back."));
    } finally {
      setPendingDelete(null);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Lending"
          subtitle="Requests for your tools, your listings and what's out right now."
        />
        <Link
          href="/lending/new"
          className="mb-5 hidden h-11 items-center gap-2 rounded-full bg-ink px-4 text-sm font-[550] text-white min-[744px]:inline-flex"
        >
          <Plus className="size-[18px]" strokeWidth={2.2} />
          List a tool
        </Link>
      </div>

      <div className="mb-4 flex gap-1 overflow-x-auto rounded-full bg-surface p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "h-10 shrink-0 rounded-full px-3.5 text-sm font-[550]",
              tab === item.id ? "bg-ink text-white" : "text-ink-2",
            )}
            onClick={() => setTab(item.id)}
          >
            <span className="min-[744px]:hidden">{item.short}</span>
            <span className="hidden min-[744px]:inline">{item.label}</span>
          </button>
        ))}
      </div>

      {tab !== "listings" ? (
        <EmptyState
          title="Nothing here yet"
          description="Requests, lent-out tools and history show up here after loans start."
        />
      ) : listings === undefined ? (
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading listings…
        </div>
      ) : listings.length === 0 ? (
        <EmptyState
          title="You haven't listed anything yet"
          description="Most people start with the thing they lend out most: a drill, a ladder, a tent."
          icon={<Package className="size-[22px]" />}
          action={
            <Link
              href="/lending/new"
              className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-[550] text-white"
            >
              List a tool
            </Link>
          }
        />
      ) : (
        <>
          <div className="overflow-hidden rounded-[20px] bg-surface min-[744px]:rounded-3xl">
            {listings.map((tool) => {
              const onLoan = tool.availability.state !== "available";
              return (
                <div
                  key={tool.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-t border-line-2 px-3.5 py-3 first:border-t-0 min-[744px]:grid-cols-[auto_minmax(0,1fr)_auto_auto]"
                >
                  <CategoryTile category={tool.category} />
                  <div className="min-w-0">
                    <div className="truncate font-semibold">{tool.name}</div>
                    <div className="text-[13px] text-muted">
                      {CATEGORY_META[tool.category].label},{" "}
                      {CONDITION_META[tool.condition].label.toLowerCase()}
                    </div>
                  </div>
                  <div className="col-span-2 flex flex-wrap items-center gap-2 min-[744px]:col-span-1">
                    {tool.status === "removed" ? (
                      <StatusPill
                        state="removed"
                        label={`Removed: ${tool.removedReason ?? "Removed"}`}
                      />
                    ) : (
                      <StatusPill
                        state={tool.availability.state}
                        backOn={tool.availability.backOn}
                      />
                    )}
                    {tool.pendingCount > 0 ? (
                      <span className="inline-flex h-[26px] items-center rounded-full bg-wait-bg px-2.5 text-[12.5px] font-semibold text-wait">
                        {tool.pendingCount}{" "}
                        {tool.pendingCount === 1 ? "request" : "requests"}
                      </span>
                    ) : null}
                  </div>
                  <div className="col-span-2 flex gap-2 min-[744px]:col-span-1">
                    {tool.status === "active" ? (
                      <>
                        <Link
                          href={`/lending/${tool.id}/edit`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-[13px] font-[550]"
                        >
                          <Pencil className="size-[15px]" />
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="inline-flex size-9 items-center justify-center rounded-full text-bad disabled:opacity-35"
                          disabled={onLoan}
                          title={
                            onLoan
                              ? "You can delete it once it's back"
                              : `Delete ${tool.name}`
                          }
                          aria-label={`Delete ${tool.name}`}
                          onClick={() => setPendingDelete(tool.id)}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 px-1 text-[13px] text-muted">
            A tool that&apos;s out on loan can be deleted once it&apos;s back.
          </p>
        </>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingDelete(null);
          }
        }}
        title="Delete listing"
        description="Neighbors will no longer see this tool on the board."
        confirmLabel="Delete listing"
        destructive
        onConfirm={() => {
          void confirmDelete();
        }}
      />
    </>
  );
}
