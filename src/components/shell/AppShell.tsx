import { Suspense, type ReactNode } from "react";
import { AccountButton } from "./AccountButton";
import { AdminShield } from "./AdminShield";
import { ConnectionNotice } from "./ConnectionNotice";
import { Logo } from "./Logo";
import { MobileTabBar } from "./MobileTabBar";
import { TopBar } from "./TopBar";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <TopBar />
      <ConnectionNotice />
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 bg-[rgba(242,242,244,0.9)] px-4 pt-[calc(10px+env(safe-area-inset-top))] pb-2.5 backdrop-blur-[14px] min-[744px]:hidden">
        <Logo />
        <div className="flex items-center gap-2">
          <AdminShield />
          <Suspense fallback={<div className="size-9 rounded-full bg-surface" />}>
            <AccountButton showName={false} />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 pt-1 pb-[calc(96px+env(safe-area-inset-bottom))] min-[744px]:px-6 min-[744px]:pt-3 min-[744px]:pb-16 min-[1180px]:px-8">
        {children}
      </main>
      <Suspense fallback={null}>
        <MobileTabBar />
      </Suspense>
    </div>
  );
}
