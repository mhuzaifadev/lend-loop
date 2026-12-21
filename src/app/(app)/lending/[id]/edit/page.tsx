import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { Suspense } from "react";
import { EditListingView } from "@/components/lending/EditListingView";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "Edit listing",
};

async function EditListingBody({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <>
      <Link
        href="/lending"
        className="mt-1 mb-1 inline-flex items-center gap-1 text-sm font-[550] text-ink-2"
      >
        <ChevronLeft className="size-[18px]" />
        Lending
      </Link>
      <PageHeader
        title="Edit listing"
        subtitle="Neighbors see the name, category, condition and description. Never your email."
      />
      <EditListingView toolId={id} />
    </>
  );
}

export default function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading listing…
        </div>
      }
    >
      <EditListingBody params={params} />
    </Suspense>
  );
}
