import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { VerifyOtp } from "@/components/verify/VerifyOtp";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("verifyTitle"), description: t("verifyDesc") };
}

export default function VerifyPage({ searchParams }: { searchParams: { email?: string } }) {
  return <VerifyOtp email={searchParams.email ?? "ban@email.com"} />;
}
