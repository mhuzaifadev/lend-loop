"use client";

import { Component, type ReactNode } from "react";
import { EmptyState } from "@/components/shell/EmptyState";
import { convexErrorMessage } from "@/lib/convex-error";

export class QueryErrorBoundary extends Component<
  { children: ReactNode; title?: string; description?: string },
  { error: unknown }
> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <EmptyState
          title={this.props.title ?? "Not available"}
          description={
            this.props.description ?? convexErrorMessage(this.state.error)
          }
        />
      );
    }
    return this.props.children;
  }
}
