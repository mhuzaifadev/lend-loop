import type { Metadata } from "next";
import { Check } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Home",
};

export default function HomePage() {
  return (
    <>
      <PageHeader title="Home" subtitle="You're all caught up." />
      <EmptyState
        title="You're all caught up"
        description="New requests and overdue tools show up here."
        icon={<Check className="size-6" strokeWidth={2.2} />}
        iconClassName="bg-ok-bg text-ok"
      />
    </>
  );
}
