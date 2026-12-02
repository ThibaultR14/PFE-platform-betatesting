import { t } from "@microbeta/i18n";
import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-semibold">{t("app.name")}</h1>
      <p className="text-slate-500">{t("app.tagline")}</p>
      <Link
        href="/app"
        className="self-start rounded-md bg-primary px-4 py-2.5 font-medium text-white transition-colors hover:bg-primary-hover"
      >
        {t("web.home.cta")}
      </Link>
    </main>
  );
}
