"use client";

import { usePreloadedQuery, type Preloaded } from "convex/react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "../../../convex/_generated/api";
import { Logo } from "@/components/shell/Logo";
import { CategoryChips } from "@/components/tools/CategoryChips";
import { CategoryTile } from "@/components/tools/CategoryTile";
import { CATEGORY_META, type Category } from "@/lib/categories";

function signInHref(toolId?: string) {
  const next = toolId ? `/browse?tool=${toolId}` : "/browse";
  return `/sign-in?redirect_url=${encodeURIComponent(next)}`;
}

export function LandingView({
  preloaded,
}: {
  preloaded: Preloaded<typeof api.tools.listPublic>;
}) {
  const tools = usePreloadedQuery(preloaded);
  const [category, setCategory] = useState<Category | "all">("all");

  const counts = useMemo(() => {
    const next: { all: number } & Partial<Record<Category, number>> = {
      all: tools.length,
    };
    for (const tool of tools) {
      next[tool.category] = (next[tool.category] ?? 0) + 1;
    }
    return next;
  }, [tools]);

  const shown =
    category === "all"
      ? tools
      : tools.filter((tool) => tool.category === category);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-[1320px] items-center justify-between px-4 py-4 min-[744px]:px-6 min-[1180px]:px-8">
        <Logo href="/" />
        <nav className="flex items-center gap-2" aria-label="Site">
          <a
            href="#available"
            className="hidden h-11 items-center rounded-full px-4 text-sm font-[550] min-[744px]:inline-flex"
          >
            What&apos;s available
          </a>
          <a
            href="#how"
            className="hidden h-11 items-center rounded-full px-4 text-sm font-[550] min-[744px]:inline-flex"
          >
            How it works
          </a>
          <Link
            href="/sign-in"
            className="inline-flex h-11 items-center rounded-full bg-ink px-[18px] text-sm font-[550] text-white hover:bg-[#26262A]"
          >
            Sign in
          </Link>
        </nav>
      </header>

      <section className="mx-auto w-full max-w-[1320px] px-4 pt-10 pb-8 min-[744px]:px-6 min-[744px]:pt-16 min-[744px]:text-center min-[1180px]:px-8">
        <h1 className="max-w-[12ch] text-[42px] leading-none font-semibold tracking-[-0.045em] min-[744px]:mx-auto min-[744px]:max-w-none min-[744px]:text-[60px] min-[1180px]:text-[76px]">
          Borrow what you need. Lend what you don&apos;t.
        </h1>
        <p className="mt-4 max-w-[36em] text-muted min-[744px]:mx-auto min-[744px]:text-base">
          LendLoop is a shared tool shelf for your street. List the things sitting
          in your garage, borrow what you need for the weekend, and get reminders
          so everything finds its way home.
        </p>
        <div className="mt-8 flex flex-wrap gap-2.5 min-[744px]:justify-center">
          <Link
            href="/sign-in"
            className="inline-flex h-[52px] items-center rounded-full bg-ink px-6 text-[15px] font-[550] text-white hover:bg-[#26262A]"
          >
            Sign in to lend or borrow
          </Link>
          <a
            href="#available"
            className="inline-flex h-[52px] items-center rounded-full border border-line bg-surface px-6 text-[15px] font-[550]"
          >
            See what&apos;s available
          </a>
        </div>
      </section>

      <section
        id="available"
        className="mx-auto w-full max-w-[1320px] px-4 pb-5 min-[744px]:px-6 min-[1180px]:px-8"
      >
        <div className="rounded-[20px] bg-surface p-5 min-[744px]:rounded-3xl min-[744px]:p-7">
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">Available now</h2>
          <p className="mt-1 text-muted">
            {tools.length} {tools.length === 1 ? "tool" : "tools"} ready to borrow
            on your street
          </p>
          <div className="mt-4 mb-4">
            <CategoryChips
              value={category}
              counts={counts}
              onChange={setCategory}
              hideEmpty
            />
          </div>
          {shown.length === 0 ? (
            <p className="text-muted">No tools in this category right now.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-2.5">
              {shown.map((tool) => (
                <Link
                  key={tool.id}
                  href={signInHref(tool.id)}
                  className="flex items-center gap-3 rounded-2xl bg-sunken p-3"
                  aria-label={`${tool.name}, ${CATEGORY_META[tool.category].label}. Sign in to borrow`}
                >
                  <CategoryTile category={tool.category} />
                  <span>
                    <span className="block font-semibold">{tool.name}</span>
                    <span className="text-[13px] text-muted">
                      {CATEGORY_META[tool.category].label}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          )}
          <p className="mt-4 text-[13px] text-muted">
            Sign in to see who&apos;s lending, check dates and send a request.
          </p>
        </div>
      </section>

      <section
        id="how"
        className="mx-auto w-full max-w-[1320px] px-4 pb-8 min-[744px]:px-6 min-[1180px]:px-8"
      >
        <div className="grid gap-3 min-[744px]:grid-cols-3">
          {[
            [
              "1",
              "List what you can lend",
              "Add a tool in under a minute: name, category, condition and a short note.",
            ],
            [
              "2",
              "Request the dates you need",
              "The owner gets an email and approves or declines. You hear back the same way.",
            ],
            [
              "3",
              "Pick up, use, return",
              "Pickup details come with the approval. If something runs late, LendLoop sends a friendly reminder.",
            ],
          ].map(([n, title, body]) => (
            <div
              key={n}
              className="rounded-[20px] bg-surface p-6 min-[744px]:rounded-3xl"
            >
              <span className="grid size-9 place-items-center rounded-full bg-ink text-sm font-semibold text-white">
                {n}
              </span>
              <h3 className="mt-7 text-xl font-semibold tracking-[-0.02em]">
                {title}
              </h3>
              <p className="mt-2 text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="mx-auto flex w-full max-w-[1320px] flex-wrap justify-between gap-2 px-4 py-8 text-[13px] text-muted min-[744px]:px-6 min-[1180px]:px-8">
        <span>LendLoop, a neighborhood tool-lending board.</span>
        <span>Your email is never shown to other neighbors.</span>
      </footer>
    </div>
  );
}
