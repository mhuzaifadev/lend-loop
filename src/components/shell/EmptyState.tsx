import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyState({
  title,
  description,
  icon,
  iconClassName,
  action,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  iconClassName?: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-[20px] bg-surface px-6 py-12 text-center min-[744px]:rounded-3xl">
      {icon ? (
        <div
          className={cn(
            "mx-auto mb-3.5 grid size-12 place-items-center rounded-[14px] bg-sunken text-muted",
            iconClassName,
          )}
        >
          {icon}
        </div>
      ) : null}
      <h2 className="text-base font-semibold tracking-[-0.01em]">{title}</h2>
      {description ? (
        <p className="mx-auto mt-1.5 max-w-[34em] text-muted">{description}</p>
      ) : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}
