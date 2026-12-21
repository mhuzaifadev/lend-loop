import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminView } from "@/components/admin/AdminView";

export const metadata: Metadata = {
  title: "Admin",
};

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
          Loading admin…
        </div>
      }
    >
      <AdminView />
    </Suspense>
  );
}
