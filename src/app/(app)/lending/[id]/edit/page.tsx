import type { Metadata } from "next";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Edit listing",
};

export default function EditListingPage() {
  return (
    <>
      <PageHeader
        title="Edit listing"
        subtitle="Neighbors see the name, category, condition and description. Never your email."
      />
      <EmptyState
        title="Nothing to edit yet"
        description="The edit form will live on this page."
      />
    </>
  );
}
