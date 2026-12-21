import type { ReactNode } from "react";

export function AttentionItem({
  leading,
  title,
  meta,
  extra,
  actions,
}: {
  leading: ReactNode;
  title: string;
  meta: ReactNode;
  extra?: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div className="grid gap-3 border-t border-line-2 py-4 first:border-t-0 min-[744px]:grid-cols-[auto_minmax(0,1fr)_auto] min-[744px]:items-start">
      <div className="flex gap-3 min-[744px]:contents">
        {leading}
        <div className="min-w-0">
          <div className="font-semibold">{title}</div>
          <div className="mt-0.5 text-[13px] text-muted">{meta}</div>
          {extra}
        </div>
      </div>
      <div className="flex flex-col gap-2 min-[744px]:flex-row min-[744px]:justify-end">
        {actions}
      </div>
    </div>
  );
}
