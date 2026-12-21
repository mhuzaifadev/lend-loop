import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { ListingForm } from "@/components/tools/ListingForm";
import { PageHeader } from "@/components/shell/PageHeader";

export const metadata: Metadata = {
  title: "List a tool",
};

export default function ListToolPage() {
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
