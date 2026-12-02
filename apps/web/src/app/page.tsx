import { t } from "@microbeta/i18n";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center gap-4 px-6">
      <h1 className="text-3xl font-semibold">{t("app.name")}</h1>
      <p className="text-muted-foreground">{t("app.tagline")}</p>
      <Button asChild size="lg" className="self-start">
        <Link href="/app">{t("web.home.cta")}</Link>
      </Button>
    </main>
  );
}
