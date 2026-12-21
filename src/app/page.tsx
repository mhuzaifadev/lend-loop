import type { Metadata } from "next";
import { preloadQuery } from "convex/nextjs";
import { connection } from "next/server";
import { Suspense } from "react";
import { api } from "../../convex/_generated/api";
import { LandingView } from "@/components/landing/LandingView";

export const metadata: Metadata = {
  title: "LendLoop",
};

async function LandingData() {
  await connection();
  const preloaded = await preloadQuery(api.tools.listPublic, {});
  return <LandingView preloaded={preloaded} />;
}

export default function LandingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full flex-1 items-center justify-center text-muted">
          Loading the board…
        </div>
      }
    >
      <LandingData />
    </Suspense>
  );
}
