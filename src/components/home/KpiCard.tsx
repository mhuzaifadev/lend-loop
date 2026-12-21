import type { ReactNode } from "react";
import Link from "next/link";

export function KpiCard({
  href,
  label,
  value,
  foot,
  icon,
}: {
  href: string;
  label: string;
  value: number | string;
  foot: ReactNode;
  icon: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="rounded-[20px] bg-surface p-4 min-[744px]:rounded-3xl min-[744px]:p-5"
    >
      <div className="flex items-start justify-between gap-2 text-[13px] font-[550] text-ink-2">
        <span>{label}</span>
        <span className="grid size-8 place-items-center rounded-full bg-sunken text-ink">
          {icon}
        </span>
      </div>
      <div className="mt-3 text-[34px] leading-none font-semibold tracking-[-0.04em] min-[744px]:text-[44px]">
        {value}
      </div>
      <div className="mt-2 text-[13px] text-muted">{foot}</div>
    </Link>
  );
}
