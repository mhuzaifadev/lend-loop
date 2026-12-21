import type { Metadata } from "next";
import { Suspense } from "react";
import { LoanView } from "@/components/loans/LoanView";

export const metadata: Metadata = {
  title: "Loan",
};

async function LoanBody({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LoanView loanId={id} />;
}

export default function LoanPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading loan…
        </div>
      }
    >
      <LoanBody params={params} />
    </Suspense>
  );
}
