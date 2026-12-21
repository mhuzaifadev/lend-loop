import type { Metadata } from "next";
import { Suspense } from "react";
import { BrowseView } from "@/components/browse/BrowseView";

export const metadata: Metadata = {
  title: "Browse",
};

export default function BrowsePage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading tools…
        </div>
      }
    >
      <BrowseView />
    </Suspense>
  );
}
