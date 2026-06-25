import type { Metadata } from "next";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";

export const metadata: Metadata = {
  title: "Thiết lập lộ trình · Smartudy",
  description: "Trả lời vài câu để Luna thiết kế lộ trình TOEIC riêng cho bạn.",
};

export default function OnboardingPage() {
  return <OnboardingFlow />;
}
