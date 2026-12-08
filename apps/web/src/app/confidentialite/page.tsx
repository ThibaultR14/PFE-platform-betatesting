import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { CornerThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: `${t("web.privacy.title")} · ${t("app.name")}` };

const SECTIONS = ["who", "data", "why", "consent", "retention", "access"] as const;

/** Page de confidentialité, liée depuis l'invitation testeur et le message d'accueil du bot. */
export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 px-6 py-12">
      <CornerThemeToggle />
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium text-primary-text">{t("app.name")}</p>
        <h1 className="text-2xl font-semibold">{t("web.privacy.title")}</h1>
        <p className="text-sm text-muted-foreground">{t("web.privacy.updated")}</p>
      </header>
      {SECTIONS.map((section) => (
        <section key={section} className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t(`web.privacy.sections.${section}.title`)}</h2>
          <p className="max-w-prose">
            {t(`web.privacy.sections.${section}.body`, { app: t("app.name") })}
          </p>
        </section>
      ))}
    </main>
  );
}
