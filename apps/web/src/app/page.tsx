import type { Plan } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import Link from "next/link";
import { signIn } from "@/auth";
import { LOGO_CHECK, LOGO_DROP, Logo, LogoMark } from "@/components/logo";
import { PlanLimits } from "@/components/plan-limits";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { devLoginEnabled } from "@/server/dev-login";
import { getOwner } from "@/server/session";

const STEPS = ["describe", "split", "send", "follow"] as const;
const PLANS: { plan: Plan; hint: "freeHint" | "proHint" }[] = [
  { plan: "FREE", hint: "freeHint" },
  { plan: "PRO", hint: "proHint" },
];

async function signInWithDiscord() {
  "use server";
  await signIn("discord", { redirectTo: "/app/campaigns" });
}

/** Bouton principal : se connecter avec Discord, ou entrer dans son espace si on l'est déjà. */
function MainAction({ signedIn, size }: { signedIn: boolean; size: "sm" | "lg" }) {
  if (signedIn) {
    return (
      <Button asChild size={size}>
        <Link href="/app">{size === "sm" ? t("web.home.nav.space") : t("web.home.cta")}</Link>
      </Button>
    );
  }
  return (
    <form action={signInWithDiscord}>
      <Button type="submit" size={size} variant={size === "sm" ? "outline" : "default"}>
        {size === "sm" ? t("web.home.nav.signIn") : t("web.signIn.button")}
      </Button>
    </form>
  );
}

/**
 * Aperçu d'un micro-test reçu dans Discord (illustration, exemple fictif).
 * Couleurs du thème sombre de Discord écrites en clair : elles imitent son interface, pas la nôtre.
 */
function DiscordPreview() {
  return (
    <figure
      aria-label={t("web.home.preview.label")}
      className="rounded-lg bg-[#313338] p-5 text-[15px] leading-relaxed text-[#DBDEE1] shadow-sm"
    >
      <div className="flex gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary">
          <svg viewBox="0 0 64 64" aria-hidden className="size-6">
            <path d={LOGO_DROP} fill="#fff" />
            <path
              d={LOGO_CHECK}
              fill="none"
              stroke="var(--primary)"
              strokeWidth={5.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="font-semibold text-white">{t("web.home.preview.bot")}</span>
            <span className="rounded-[3px] bg-[#5865F2] px-1 text-[10px] leading-4 font-semibold text-white">
              {t("web.home.preview.badge")}
            </span>
            <span className="text-xs text-[#949BA4]">{t("web.home.preview.time")}</span>
          </div>
          <p className="text-sm text-[#B5BAC1]">{t("web.home.preview.intro")}</p>
          <div className="flex flex-col gap-2 border-l-4 border-primary pl-3">
            <p className="font-medium text-white">{t("web.home.preview.question")}</p>
            <div className="flex flex-wrap gap-1.5" aria-hidden>
              {[1, 2, 3, 4, 5].map((n) => (
                <span
                  key={n}
                  className={
                    n === 4
                      ? "rounded-[3px] bg-[#248046] px-3 py-1 text-sm font-medium text-white"
                      : "rounded-[3px] bg-[#4E5058] px-3 py-1 text-sm font-medium text-white/60"
                  }
                >
                  {n}
                </span>
              ))}
            </div>
            <p className="text-sm">{t("web.home.preview.answered")}</p>
          </div>
          <div className="flex flex-col gap-2 border-l-4 border-primary pl-3">
            <p className="font-medium text-white">{t("web.home.preview.next")}</p>
            <span className="self-start rounded-[3px] bg-[#5865F2] px-3 py-1 text-sm font-medium text-white">
              {t("web.home.preview.reply")}
            </span>
          </div>
        </div>
      </div>
    </figure>
  );
}

export default async function HomePage() {
  const owner = await getOwner();
  const signedIn = owner !== null;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-6">
          <Link href="/" aria-label={t("app.name")}>
            <Logo />
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <MainAction signedIn={signedIn} size="sm" />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:py-24">
          <div className="flex flex-col gap-6">
            <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">
              {t("app.tagline")}
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground">{t("web.home.hero.intro")}</p>
            <div className="flex flex-col items-start gap-3">
              <MainAction signedIn={signedIn} size="lg" />
              {signedIn ? null : (
                <p className="text-sm text-muted-foreground">{t("web.home.hero.hint")}</p>
              )}
              {!signedIn && devLoginEnabled() ? (
                <Link
                  href="/connexion"
                  className="text-sm font-medium text-warning-text underline underline-offset-4"
                >
                  {t("web.home.hero.devLogin")}
                </Link>
              ) : null}
            </div>
          </div>
          <DiscordPreview />
        </section>

        <section className="border-y bg-card">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 py-16">
            <h2 className="text-2xl font-semibold tracking-tight">{t("web.home.steps.title")}</h2>
            <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((step, index) => (
                <li key={step} className="flex flex-col gap-2">
                  <span
                    aria-hidden
                    className="grid size-8 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                  >
                    {index + 1}
                  </span>
                  <h3 className="font-semibold">{t(`web.home.steps.${step}.title`)}</h3>
                  <p className="text-sm text-muted-foreground">
                    {t(`web.home.steps.${step}.body`)}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-16 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <h2 className="text-2xl font-semibold tracking-tight">{t("web.home.testers.title")}</h2>
            <p className="text-muted-foreground">{t("web.home.testers.body")}</p>
          </div>
          <div className="flex flex-col gap-4">
            <h2 className="text-2xl font-semibold tracking-tight">{t("web.home.plans.title")}</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {PLANS.map(({ plan, hint }) => (
                <Card key={plan} data-testid={`home-plan-${plan}`}>
                  <CardContent className="flex flex-col gap-3">
                    <h3 className="text-lg font-semibold">{t(`web.plan.names.${plan}`)}</h3>
                    <p className="text-sm text-muted-foreground">{t(`web.home.plans.${hint}`)}</p>
                    <PlanLimits plan={plan} />
                  </CardContent>
                </Card>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{t("web.plan.provisional")}</p>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-6 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <LogoMark className="size-4" />
            {t("app.name")}
          </span>
          <Link href="/confidentialite" className="hover:text-foreground">
            {t("web.home.footer.privacy")}
          </Link>
        </div>
      </footer>
    </div>
  );
}
