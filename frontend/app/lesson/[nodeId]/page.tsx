import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthGuard } from "@/components/AuthGuard";
import { LessonScreen } from "@/components/lesson/LessonScreen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("lessonTitle"), description: t("lessonDesc") };
}

export default function LessonPage({ params }: { params: { nodeId: string } }) {
  return (
    <AuthGuard>
      {/* key by nodeId so navigating to the next lesson fully resets the screen */}
      <LessonScreen key={params.nodeId} nodeId={params.nodeId} />
    </AuthGuard>
  );
}
