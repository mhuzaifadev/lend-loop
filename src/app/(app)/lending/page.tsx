import type { Metadata } from "next";
import { Package } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Lending",
};

export default function LendingPage() {
  return (
    <>
      <PageHeader
        title="Lending"
        subtitle="Requests for your tools, your listings and what's out right now."
      />
      <EmptyState
        title="You haven't listed anything yet"
        description="Most people start with the thing they lend out most: a drill, a ladder, a tent."
        icon={<Package className="size-[22px]" />}
      />
    </>
  );
}
