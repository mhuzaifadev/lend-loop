import { BadgeCheck } from "lucide-react";
import { cn } from "@/lib/utils";

export function TrustedBadge({
  iconOnly = false,
  className,
}: {
  iconOnly?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-[12.5px] font-semibold text-blue",
        className,
      )}
      title="Trusted Lender"
    >
      <BadgeCheck className="size-[15px]" strokeWidth={2} />
      {iconOnly ? <span className="sr-only">Trusted Lender</span> : "Trusted Lender"}
    </span>
  );
}
