"use client";

import Link from "next/link";
import { Shield } from "lucide-react";
import { useMe } from "@/hooks/useStoreUser";

export function AdminShield() {
  const me = useMe();
  if (me?.role !== "admin") {
    return null;
  }

  return (
    <Link
      href="/admin"
      aria-label="Admin"
      className="grid size-9 place-items-center rounded-full border border-line bg-surface text-ink hover:border-[#D2D2D8]"
    >
      <Shield className="size-[18px]" strokeWidth={1.8} />
    </Link>
  );
}
