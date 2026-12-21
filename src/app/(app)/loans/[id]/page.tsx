import type { Metadata } from "next";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Loan",
};

export default function LoanPage() {
  return (
    <>
      <PageHeader title="Loan" subtitle="Progress, pickup details and activity." />
      <EmptyState
        title="No loan to show"
        description="Loan progress and activity will show up here."
      />
    </>
  );
}
