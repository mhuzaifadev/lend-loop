import type { Metadata } from "next";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Admin",
};

export default function AdminPage() {
  return (
    <>
      <PageHeader title="Admin" subtitle="Loans, listings, lenders and automation." />
      <EmptyState
        title="Nothing to review yet"
        description="Loans, listings, lenders and automation will show up here."
      />
    </>
  );
}
