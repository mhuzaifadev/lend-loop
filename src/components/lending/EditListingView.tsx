"use client";

import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { EmptyState } from "@/components/shell/EmptyState";
import { ListingForm } from "@/components/tools/ListingForm";
import { useStoreUserReady } from "@/hooks/useStoreUser";

export function EditListingView({ toolId }: { toolId: string }) {
  const isReady = useStoreUserReady();
  const tool = useQuery(
    api.tools.get,
    isReady ? { toolId: toolId as Id<"tools"> } : "skip",
  );

  if (!isReady || tool === undefined) {
    return (
      <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
        Loading listing…
      </div>
    );
  }

  if (!tool.owner.isMe) {
    return (
      <EmptyState
        title="You can only edit your own listings"
        description="Open Lending to see the tools you have listed."
      />
    );
  }

  return (
    <ListingForm
      toolId={tool.id}
      initial={{
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
      }}
    />
  );
}
