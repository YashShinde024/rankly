import { OnboardingGate } from "@/components/onboarding/onboarding-gate";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Workspace Setup | Rankly",
  description: "Configure your website intelligence report.",
  robots: { index: false, follow: false },
};

export default function OnboardingPage() {
  return <OnboardingGate />;
}
