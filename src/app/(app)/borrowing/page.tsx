import type { Metadata } from "next";
import { Suspense } from "react";
import { BorrowingView } from "@/components/borrowing/BorrowingView";

export const metadata: Metadata = {
  title: "Borrowing",
};

export default function BorrowingPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading requests…
        </div>
      }
    >
      <BorrowingView />
    </Suspense>
  );
}
