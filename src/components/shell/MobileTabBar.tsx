"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowDownLeft,
  ArrowUpRight,
  House,
  Plus,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/home", label: "Home", icon: House },
  { href: "/browse", label: "Browse", icon: Search },
  { href: "/lending", label: "Lending", icon: ArrowUpRight },
  { href: "/borrowing", label: "Borrowing", icon: ArrowDownLeft },
] as const;

function isActive(pathname: string, href: string): boolean {
  if (href === "/lending") {
    return pathname === "/lending" || pathname.startsWith("/lending/");
  }
  if (href === "/borrowing") {
    return (
      pathname === "/borrowing" ||
      pathname.startsWith("/borrowing/") ||
      pathname.startsWith("/loans/")
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function MobileTabBar() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-[rgba(255,255,255,0.94)] px-1.5 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom))] backdrop-blur-[14px] min-[744px]:hidden"
    >
      {TABS.slice(0, 2).map((tab) => (
        <TabLink key={tab.href} {...tab} current={isActive(pathname, tab.href)} />
      ))}
      <Link
        href="/lending/new"
        aria-label="List a tool"
        className="flex min-h-12 items-center justify-center"
      >
        <span className="grid size-[52px] place-items-center rounded-[18px] bg-ink text-lime shadow-[0_8px_20px_-8px_rgba(0,0,0,0.5)]">
          <Plus className="size-6" strokeWidth={2.4} />
        </span>
      </Link>
      {TABS.slice(2).map((tab) => (
        <TabLink key={tab.href} {...tab} current={isActive(pathname, tab.href)} />
      ))}
    </nav>
  );
}

function TabLink({
  href,
  label,
  icon: Icon,
  current,
}: {
  href: string;
  label: string;
  icon: typeof House;
  current: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex min-h-12 flex-col items-center justify-center gap-[3px] py-1 text-[11px] font-semibold text-muted",
        current && "text-ink",
      )}
    >
      <Icon className="size-[22px]" strokeWidth={current ? 2.2 : 1.8} />
      {label}
    </Link>
  );
}
