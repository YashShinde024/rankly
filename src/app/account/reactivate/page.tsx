import type { Metadata } from "next";
import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { ReactivateView } from "./reactivate-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reactivate your account | Rankly",
  description: "Restore your deactivated Rankly workspace.",
  robots: { index: false, follow: false },
};

export default function ReactivatePage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="mx-auto w-full max-w-md px-4 sm:px-6 py-16 sm:py-24">
          <ReactivateView />
        </main>
      </div>
      <Footer />
    </div>
  );
}
