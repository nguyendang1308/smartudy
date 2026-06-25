import type { Metadata } from "next";
import { AuthGuard } from "@/components/AuthGuard";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";

export const metadata: Metadata = {
  title: "Thiết lập lộ trình · Smartudy",
  description: "Trả lời vài câu để Luna thiết kế lộ trình TOEIC riêng cho bạn.",
};

export default function OnboardingPage() {
  return (
    <AuthGuard>
      <OnboardingFlow />
    </AuthGuard>
  );
}
