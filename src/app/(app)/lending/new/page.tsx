import type { Metadata } from "next";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "List a tool",
};

export default function ListToolPage() {
  return (
    <>
      <PageHeader
        title="List a tool"
        subtitle="Neighbors see the name, category, condition and description. Never your email."
      />
      <EmptyState
        title="Nothing to list yet"
        description="The listing form will live on this page."
      />
    </>
  );
}
