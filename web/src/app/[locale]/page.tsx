import { useTranslations } from "next-intl";

export default function HomePage() {
  const t = useTranslations("Home");
  return (
    <main className="container mx-auto py-12">
      <h1 className="text-4xl font-bold text-trust-600">{t("title")}</h1>
    </main>
  );
}
