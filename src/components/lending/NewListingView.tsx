"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/shell/PageHeader";
import { ListingForm } from "@/components/tools/ListingForm";

export function NewListingView() {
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
        title="List a tool"
        subtitle="Neighbors see the name, category, condition and description. Never your email."
      />
      <ListingForm />
    </>
  );
}
