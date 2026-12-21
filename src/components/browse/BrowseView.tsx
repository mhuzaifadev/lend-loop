"use client";

import { usePaginatedQuery, useQuery } from "convex/react";
import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";
import { CategoryChips } from "@/components/tools/CategoryChips";
import { ToolCard } from "@/components/tools/ToolCard";
import { ToolRow } from "@/components/tools/ToolRow";
import { ToolSheet } from "@/components/tools/ToolSheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useStoreUserReady } from "@/hooks/useStoreUser";
import { isCategory, type Category } from "@/lib/categories";
import { cn } from "@/lib/utils";

function sortTools<T extends { owner: { isMe: boolean }; availability: { state: string } }>(
  tools: T[],
): T[] {
  return [...tools].sort((a, b) => {
    if (a.owner.isMe !== b.owner.isMe) {
      return a.owner.isMe ? 1 : -1;
    }
    const aAvail = a.availability.state === "available" ? 0 : 1;
    const bAvail = b.availability.state === "available" ? 0 : 1;
    return aAvail - bAvail;
  });
}

export function BrowseView() {
  const isReady = useStoreUserReady();
  const isTabletUp = useMediaQuery("(min-width: 744px)");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const categoryParam = searchParams.get("category") ?? "all";
  const category: Category | "all" = isCategory(categoryParam)
    ? categoryParam
    : "all";
  const available = searchParams.get("available") === "1";
  const toolParam = searchParams.get("tool");
  const toolId = toolParam ? (toolParam as Id<"tools">) : null;

  const counts = useQuery(api.tools.counts, isReady ? {} : "skip");
  const listArgs = useMemo(
    () =>
      isReady
        ? {
            search: q.trim() || undefined,
            category: category === "all" ? undefined : category,
            availability: available ? ("available" as const) : ("all" as const),
          }
        : "skip",
    [available, category, isReady, q],
  );
  const { results, status, loadMore } = usePaginatedQuery(
    api.tools.list,
    listArgs,
    { initialNumItems: 24 },
  );
  const openRequests = useQuery(
    api.loans.myRequests,
    isReady ? { filter: "open" } : "skip",
  );
  const askedByLoanId = useMemo(() => {
    const map = new Map<string, { startDate: string; endDate: string }>();
    for (const loan of openRequests ?? []) {
      map.set(loan.id, { startDate: loan.startDate, endDate: loan.endDate });
    }
    return map;
  }, [openRequests]);

  function updateParams(next: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (!value) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  const tools = sortTools(results);
  const subtitle = counts
    ? `${counts.available} of ${counts.all} tools available today`
    : "Tools neighbors are sharing nearby.";

  return (
    <>
      <PageHeader title="Browse" subtitle={subtitle} />
      <div className="mb-4 flex flex-col gap-3 min-[744px]:flex-row min-[744px]:items-center">
        <label className="flex h-12 flex-1 items-center gap-2 rounded-full border border-line bg-surface px-4">
          <span className="sr-only">Search tools</span>
          <Search className="size-5 text-muted" />
          <input
            type="search"
            value={q}
            placeholder="Search drills, ladders, tents…"
            autoComplete="off"
            className="h-full w-full bg-transparent outline-none"
            onChange={(event) => updateParams({ q: event.target.value || null })}
          />
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={available}
          className="inline-flex h-12 items-center gap-2.5 rounded-full px-1 text-sm font-[550]"
          onClick={() => updateParams({ available: available ? null : "1" })}
        >
          <span
            className={cn(
              "relative h-7 w-11 rounded-full transition-colors",
              available ? "bg-ink" : "bg-line",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-6 rounded-full bg-white transition-transform",
                available ? "translate-x-[18px]" : "translate-x-0.5",
              )}
            />
          </span>
          Available now
        </button>
      </div>

      <div className="mb-4">
        <CategoryChips
          value={category}
          counts={
            counts
              ? { all: counts.all, ...counts.byCategory }
              : { all: 0 }
          }
          onChange={(next) =>
            updateParams({ category: next === "all" ? null : next })
          }
        />
      </div>

      {status === "LoadingFirstPage" || !isReady ? (
        <div className="grid gap-3 min-[744px]:grid-cols-[repeat(auto-fill,minmax(236px,1fr))]">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton
              key={index}
              className="h-[212px] rounded-[20px] bg-surface"
            />
          ))}
        </div>
      ) : tools.length === 0 ? (
        <EmptyState
          title="Nothing matches that"
          description="Try a different word or category. Got one yourself? List it and neighbors can borrow it."
          icon={<Search className="size-[22px]" />}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                className="inline-flex h-11 items-center rounded-full border border-line bg-surface px-4 text-sm font-[550]"
                onClick={() =>
                  updateParams({ q: null, category: null, available: null })
                }
              >
                Clear filters
              </button>
              <Link
                href="/lending/new"
                className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-[550] text-white"
              >
                List a tool
              </Link>
            </div>
          }
        />
      ) : isTabletUp ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(236px,1fr))] gap-3">
          {tools.map((tool) => (
            <ToolCard
              key={tool.id}
              tool={tool}
              askedRange={
                tool.myOpenRequest
                  ? askedByLoanId.get(tool.myOpenRequest.loanId)
                  : undefined
              }
              onOpen={(id) => updateParams({ tool: id })}
            />
          ))}
        </div>
      ) : (
        <div className="overflow-hidden rounded-[20px] bg-surface">
          {tools.map((tool) => (
            <ToolRow
              key={tool.id}
              tool={tool}
              askedRange={
                tool.myOpenRequest
                  ? askedByLoanId.get(tool.myOpenRequest.loanId)
                  : undefined
              }
              onOpen={(id) => updateParams({ tool: id })}
            />
          ))}
        </div>
      )}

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

      <ToolSheet
        toolId={toolId}
        onClose={() => updateParams({ tool: null })}
      />
    </>
  );
}
