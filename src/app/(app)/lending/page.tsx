import type { Metadata } from "next";
import { Suspense } from "react";
import { LendingView } from "@/components/lending/LendingView";

export const metadata: Metadata = {
  title: "Lending",
};

export default function LendingPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading listings…
        </div>
      }
    >
      <LendingView />
    </Suspense>
  );
}
