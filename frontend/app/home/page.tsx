import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthGuard } from "@/components/AuthGuard";
import { HomeJourney } from "@/components/home/HomeJourney";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("homeTitle"), description: t("homeDesc") };
}

export default function HomePage() {
  return (
    <AuthGuard>
      <HomeJourney />
    </AuthGuard>
  );
}
