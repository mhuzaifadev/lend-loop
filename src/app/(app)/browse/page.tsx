import type { Metadata } from "next";
import { Search } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Browse",
};

export default function BrowsePage() {
  return (
    <>
      <PageHeader
        title="Browse"
        subtitle="Tools neighbors are sharing nearby."
      />
      <EmptyState
        title="No tools to browse yet"
        description="When neighbors list tools, they will show up here."
        icon={<Search className="size-[22px]" />}
      />
    </>
  );
}
