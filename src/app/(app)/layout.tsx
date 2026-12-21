import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/AppShell";
import { StoreUser } from "@/hooks/StoreUser";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <StoreUser>
      <AppShell>{children}</AppShell>
    </StoreUser>
  );
}
