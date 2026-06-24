import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Be_Vietnam_Pro, Space_Grotesk } from "next/font/google";
import "./globals.css";

// Fonts (next/font/google), exposed as CSS variables consumed by globals.css:
//   --font-jakarta       -> headings        (Plus Jakarta Sans)
//   --font-be-vietnam    -> body            (Be Vietnam Pro)
//   --font-space-grotesk -> numeric / stats (Space Grotesk)
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin", "vietnamese"],
  weight: ["500", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Smartudy — Luyện TOEIC cùng AI · Dark Gaming",
  description:
    "Smartudy biến việc luyện thi TOEIC thành cuộc chơi mỗi ngày — lộ trình do AI tạo, nhân vật AI luyện Nghe & Nói, XP và streak.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="vi"
      className={`${jakarta.variable} ${beVietnam.variable} ${spaceGrotesk.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
