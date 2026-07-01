import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthGuard } from "@/components/AuthGuard";
import { Characters } from "@/components/character/Characters";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return { title: t("charactersTitle"), description: t("charactersDesc") };
}

export default function CharacterPage() {
  return (
    <AuthGuard>
      <Characters />
    </AuthGuard>
  );
}
