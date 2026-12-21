import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { AccountButton } from "./AccountButton";
import { Logo } from "./Logo";
import { PillNav } from "./PillNav";

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 hidden bg-[rgba(242,242,244,0.86)] backdrop-blur-[14px] backdrop-saturate-[1.4] min-[744px]:block">
      <div className="mx-auto grid max-w-[1320px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-8 py-3.5 min-[744px]:max-[1179px]:grid-cols-[auto_1fr_auto] min-[744px]:max-[1179px]:px-6">
        <Logo />
        <div className="justify-self-center">
          <Suspense
            fallback={
              <div className="h-12 w-[22rem] rounded-full border border-line bg-surface" />
            }
          >
            <PillNav />
          </Suspense>
        </div>
        <div className="flex items-center justify-end gap-2.5">
          <Link
            href="/lending/new"
            aria-label="List a tool"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-ink px-[18px] text-sm font-[550] text-white hover:bg-[#26262A] min-[744px]:max-[1179px]:size-11 min-[744px]:max-[1179px]:px-0"
          >
            <Plus className="size-[18px]" strokeWidth={2.2} />
            <span className="min-[744px]:max-[1179px]:hidden">List a tool</span>
          </Link>
          <Suspense fallback={<div className="size-11 rounded-full bg-surface" />}>
            <AccountButton showName />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
