import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Be_Vietnam_Pro, Space_Grotesk } from "next/font/google";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { CelebrationProvider } from "@/components/celebration/Celebration";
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

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("appTitle"), description: t("appDesc") };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Cookie-driven locale (no i18n routing). messages come from i18n/request.ts.
  const locale = await getLocale();
  const messages = await getMessages();
  return (
    <html
      lang={locale}
      className={`${jakarta.variable} ${beVietnam.variable} ${spaceGrotesk.variable}`}
    >
      <body>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <CelebrationProvider>{children}</CelebrationProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
