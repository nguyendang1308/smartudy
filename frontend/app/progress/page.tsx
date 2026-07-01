import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthGuard } from "@/components/AuthGuard";
import { Progress } from "@/components/progress/Progress";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("progressTitle"), description: t("progressDesc") };
}

export default function ProgressPage() {
  return (
    <AuthGuard>
      <Progress />
    </AuthGuard>
  );
}
