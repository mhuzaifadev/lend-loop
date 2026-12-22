"use client";

import { useQuery } from "convex/react";
import {
  ArrowUpRight,
  Package,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { notFound, usePathname, useRouter, useSearchParams } from "next/navigation";
import { api } from "../../../convex/_generated/api";
import { AdminAuditTab } from "@/components/admin/AdminAuditTab";
import { AdminAutomationTab } from "@/components/admin/AdminAutomationTab";
import { AdminLendersTab } from "@/components/admin/AdminLendersTab";
import { AdminListingsTab } from "@/components/admin/AdminListingsTab";
import { AdminLoansTab } from "@/components/admin/AdminLoansTab";
import { KpiCard } from "@/components/home/KpiCard";
import { PageHeader } from "@/components/shell/PageHeader";
import { SegmentedTabs } from "@/components/shell/SegmentedTabs";
import { useMe, useStoreUserReady } from "@/hooks/useStoreUser";
import {
  ADMIN_TABS,
  isAdminTab,
  isLoanFilter,
  type AdminTabId,
  type LoanFilterId,
} from "@/lib/admin-ui";

export function AdminView() {
  const isReady = useStoreUserReady();
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const tab: AdminTabId = isAdminTab(tabParam) ? tabParam : "loans";
  const filterParam = searchParams.get("status");
  const loanFilter: LoanFilterId = isLoanFilter(filterParam)
    ? filterParam
    : "all";

  const isAdmin = me?.role === "admin";
  const counts = useQuery(api.admin.counts, isReady && isAdmin ? {} : "skip");

  if (!isReady || me === undefined) {
    return (
      <div className="rounded-[20px] bg-surface px-6 py-12 text-center text-muted">
        Loading admin…
      </div>
    );
  }

  if (!isAdmin) {
    notFound();
  }

  function updateParams(next: Record<string, string | null>) {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(next)) {
      if (value === null) {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname);
  }

  function setTab(next: AdminTabId) {
    updateParams({
      tab: next === "loans" ? null : next,
      status: next === "loans" ? searchParams.get("status") : null,
    });
  }

  return (
    <>
      <PageHeader
        title="Admin"
        subtitle="Every action here is checked again on the server and written to the audit log."
      />

      <div className="mb-5 grid grid-cols-2 gap-3 min-[1180px]:grid-cols-4">
        <KpiCard
          href="/admin?tab=loans"
          label="Active loans"
          value={counts?.activeLoans ?? 0}
          foot={`${counts?.requestsWaiting ?? 0} requests waiting`}
          icon={<ArrowUpRight className="size-[18px]" />}
        />
        <KpiCard
          href="/admin?tab=loans&status=overdue"
          label="Overdue"
          value={counts?.overdue ?? 0}
          foot="Reminders go out daily at 09:00"
          icon={<TriangleAlert className="size-[18px]" />}
        />
        <KpiCard
          href="/admin?tab=listings"
          label="Listings"
          value={counts?.listings ?? 0}
          foot={`${counts?.listingsRemoved ?? 0} removed`}
          icon={<Package className="size-[18px]" />}
        />
        <KpiCard
          href="/admin?tab=automation"
          label="Automation"
          value={
            counts === undefined
              ? "…"
              : counts.openIssues > 0
                ? counts.openIssues
                : "OK"
          }
          foot={
            counts?.openIssues
              ? `${counts.openIssues === 1 ? "1 open issue" : `${counts.openIssues} open issues`}`
              : "All runs healthy"
          }
          icon={<Zap className="size-[18px]" />}
        />
      </div>

      <SegmentedTabs tabs={[...ADMIN_TABS]} value={tab} onChange={setTab} />

      {tab === "loans" ? (
        <AdminLoansTab
          filter={loanFilter}
          onFilter={(next) =>
            updateParams({ status: next === "all" ? null : next })
          }
        />
      ) : null}
      {tab === "listings" ? <AdminListingsTab /> : null}
      {tab === "lenders" ? <AdminLendersTab /> : null}
      {tab === "audit" ? <AdminAuditTab /> : null}
      {tab === "automation" ? <AdminAutomationTab /> : null}
    </>
  );
}
