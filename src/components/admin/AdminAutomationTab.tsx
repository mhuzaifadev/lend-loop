import { Zap } from "lucide-react";
import { EmptyState } from "@/components/shell/EmptyState";

export function AdminAutomationTab() {
  return (
    <EmptyState
      icon={<Zap className="size-5" />}
      title="Nothing to review yet"
      description="Automation shows up here after delivery is connected."
    />
  );
}
