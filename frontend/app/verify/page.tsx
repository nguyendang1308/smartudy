import type { Metadata } from "next";
import { VerifyOtp } from "@/components/verify/VerifyOtp";

export const metadata: Metadata = {
  title: "Xác nhận email · Smartudy",
  description: "Nhập mã 6 số đã gửi tới email để hoàn tất đăng ký Smartudy.",
};

export default function VerifyPage({ searchParams }: { searchParams: { email?: string } }) {
  return <VerifyOtp email={searchParams.email ?? "ban@email.com"} />;
}
