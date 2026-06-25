import type { Metadata } from "next";
import { AuthGuard } from "@/components/AuthGuard";
import { HomeJourney } from "@/components/home/HomeJourney";

export const metadata: Metadata = {
  title: "Bản đồ hành trình · Smartudy",
  description: "Tiếp tục hành trình học TOEIC của bạn — bài học, nhiệm vụ hằng ngày và tiến độ.",
};

export default function HomePage() {
  return (
    <AuthGuard>
      <HomeJourney />
    </AuthGuard>
  );
}
