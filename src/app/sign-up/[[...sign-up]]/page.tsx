import type { Metadata } from "next";
import { SignUp } from "@clerk/nextjs";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Sign up",
};

export default function SignUpPage() {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center px-4 py-12">
      <Suspense fallback={<div className="h-[28rem] w-full max-w-md rounded-3xl bg-surface" />}>
        <SignUp />
      </Suspense>
    </main>
  );
}
