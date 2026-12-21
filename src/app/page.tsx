import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/shell/Logo";

export const metadata: Metadata = {
  title: "LendLoop",
};

export default function LandingPage() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-[1320px] items-center justify-between px-4 py-4 min-[744px]:px-6 min-[1180px]:px-8">
        <Logo href="/" />
        <Link
          href="/sign-in"
          className="inline-flex h-11 items-center rounded-full bg-ink px-[18px] text-sm font-[550] text-white hover:bg-[#26262A]"
        >
          Sign in
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center px-4 py-16 min-[744px]:items-center min-[744px]:px-6 min-[744px]:text-center min-[1180px]:px-8">
        <h1 className="max-w-[12ch] text-[42px] leading-none font-semibold tracking-[-0.045em] min-[744px]:max-w-none min-[744px]:text-[60px] min-[1180px]:text-[76px]">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="mt-4 max-w-[36em] text-muted min-[744px]:text-base">
          A neighborhood board for tools. Sign in to list what you have or ask
          to borrow what you need.
        </p>
        <div className="mt-8">
          <Link
            href="/sign-in"
            className="inline-flex h-[52px] items-center rounded-full bg-ink px-6 text-[15px] font-[550] text-white hover:bg-[#26262A]"
          >
            Sign in to lend or borrow
          </Link>
        </div>
      </main>
    </div>
  );
}
