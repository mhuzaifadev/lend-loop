import Link from "next/link";
import { EmptyState } from "@/components/shell/EmptyState";

export default function NotFound() {
  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col px-4 py-16 min-[744px]:px-6 min-[1180px]:px-8">
      <EmptyState
        title="Page not found"
        description="That page isn't available."
        action={
          <Link
            href="/home"
            className="inline-flex h-11 items-center rounded-full bg-ink px-4 text-sm font-[550] text-white"
          >
            Go home
          </Link>
        }
      />
    </div>
  );
}
