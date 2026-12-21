import type { Metadata } from "next";
import { SignIn } from "@clerk/nextjs";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function SignInPage() {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="h-[28rem] w-full max-w-md rounded-3xl bg-surface" />}>
        <SignIn />
      </Suspense>
    </main>
  );
}
