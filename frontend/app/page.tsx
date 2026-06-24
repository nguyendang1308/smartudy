import { Nav } from "@/components/Nav";
import { Hero } from "@/components/Hero";
import { HowItWorks } from "@/components/HowItWorks";
import { Features } from "@/components/Features";
import { Characters } from "@/components/Characters";
import { GameStrip } from "@/components/GameStrip";
import { Faq } from "@/components/Faq";
import { CtaBand } from "@/components/CtaBand";
import { Footer } from "@/components/Footer";
import { ScrollReveal } from "@/components/ScrollReveal";

export default function Home() {
  return (
    <>
      <Nav />
      <main id="top">
        <Hero />
        <HowItWorks />
        <Features />
        <Characters />
        <GameStrip />
        <Faq />
        <CtaBand />
      </main>
      <Footer />
      <ScrollReveal />
    </>
  );
}
