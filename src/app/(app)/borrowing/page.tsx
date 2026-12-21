import type { Metadata } from "next";
import { ArrowDownLeft } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Borrowing",
};

export default function BorrowingPage() {
  return (
    <>
      <PageHeader
        title="Borrowing"
        subtitle="Requests you've sent and tools you're borrowing."
      />
      <EmptyState
        title="No requests yet"
        description="When you ask to borrow a tool, it will show up here."
        icon={<ArrowDownLeft className="size-[22px]" />}
      />
    </>
  );
}
