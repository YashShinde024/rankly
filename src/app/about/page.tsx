import { Navbar } from "@/components/navbar/navbar";
import { Footer } from "@/components/footer/footer";
import { AboutStory } from "@/components/about/about-story";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Rankly — Website Intelligence for the Search & AI Era",
  description:
    "Why Rankly exists: visibility is changing. Websites are now discovered across search engines, answer engines, and generative AI. Our philosophy, our scoring, and our home at Nyxen.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#FBFBFA] text-[#121214] flex flex-col justify-between">
      <div>
        <Navbar />
        <AboutStory />
      </div>
      <Footer />
    </div>
  );
}
