import type { Metadata } from "next";
import { DeletionPendingView } from "./deletion-pending-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Deletion scheduled | Rankly",
  description: "Your Rankly account is scheduled for deletion. Review the date or cancel.",
  robots: { index: false, follow: false },
};

export default function DeletionPendingPage() {
  return <DeletionPendingView />;
}
