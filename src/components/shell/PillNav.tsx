"use client";

import { useQuery } from "convex/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { api } from "../../../convex/_generated/api";
import { useMe, useStoreUserReady } from "@/hooks/useStoreUser";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/home", label: "Home" },
  { href: "/browse", label: "Browse" },
  { href: "/lending", label: "Lending" },
  { href: "/borrowing", label: "Borrowing" },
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

export function PillNav() {
  const pathname = usePathname();
  const me = useMe();
  const isReady = useStoreUserReady();
  const counts = useQuery(api.loans.counts, isReady ? {} : "skip");
  const pending = counts?.incomingPending ?? 0;
  const items =
    me?.role === "admin" ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;

  return (
    <nav
      aria-label="Main"
      className="flex gap-0.5 rounded-full border border-line bg-surface p-1 shadow-[0_1px_2px_rgba(11,11,12,0.04)]"
    >
      {items.map((item) => {
        const current = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-[550] text-ink-2 hover:bg-sunken hover:text-ink min-[744px]:max-[1179px]:px-3.5",
              current && "bg-ink text-white hover:bg-ink hover:text-white",
            )}
          >
            {item.label}
            {item.href === "/lending" && pending > 0 ? (
              <span
                className={cn(
                  "grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold",
                  current ? "bg-lime text-ink" : "bg-lime text-ink",
                )}
              >
                {pending}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
