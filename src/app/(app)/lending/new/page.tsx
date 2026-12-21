import type { Metadata } from "next";
import { NewListingView } from "@/components/lending/NewListingView";

export const metadata: Metadata = {
  title: "List a tool",
};

export default function ListToolPage() {
  return <NewListingView />;
}
