import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthGuard } from "@/components/AuthGuard";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("onboardingTitle"), description: t("onboardingDesc") };
}

export default function OnboardingPage() {
  return (
    <AuthGuard>
      <OnboardingFlow />
    </AuthGuard>
  );
}
