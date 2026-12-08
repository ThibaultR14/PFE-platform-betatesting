import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { devLoginEnabled, devLoginOwners } from "@/server/dev-login";
import { safeCallbackPath } from "@/server/redirect";
import { getOwner } from "@/server/session";
import { CornerThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { title: `${t("web.signIn.title")} · ${t("app.name")}` };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const KNOWN_ERRORS = ["AccessDenied", "Configuration"] as const;

function errorMessage(code: string | string[] | undefined): string | null {
  if (!code) return null;
  const value = Array.isArray(code) ? code[0] : code;
  const known = KNOWN_ERRORS.find((k) => k === value);
  return known ? t(`web.signIn.errors.${known}`) : t("web.signIn.errors.generic");
}

export default async function SignInPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const callbackPath = safeCallbackPath(params.callbackUrl);

  if (await getOwner()) {
    redirect(callbackPath);
  }

  const error = errorMessage(params.error);

  async function signInWithDiscord() {
    "use server";
    await signIn("discord", { redirectTo: callbackPath });
  }

  async function signInAsDevOwner(formData: FormData) {
    "use server";
    await signIn("dev", { ownerId: formData.get("ownerId"), redirectTo: callbackPath });
  }

  const devOwners = devLoginEnabled() ? await devLoginOwners() : null;

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <CornerThemeToggle />
      <div className="flex flex-col gap-2">
        <Logo className="text-lg" />
        <h1 className="text-2xl font-semibold">{t("web.signIn.title")}</h1>
        <p className="text-muted-foreground">{t("web.signIn.intro")}</p>
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
        >
          {error}
        </p>
      ) : null}
      <form action={signInWithDiscord}>
        <Button type="submit" size="lg" className="w-full">
          {t("web.signIn.button")}
        </Button>
      </form>
      {devOwners ? (
        <section
          aria-labelledby="dev-login-title"
          className="flex flex-col gap-3 rounded-lg border border-dashed border-warning/60 bg-warning/5 p-4"
          data-testid="dev-login"
        >
          <div className="flex flex-col gap-1">
            <h2 id="dev-login-title" className="text-sm font-semibold">
              {t("web.signIn.dev.title")}
            </h2>
            <p className="text-sm text-muted-foreground">{t("web.signIn.dev.intro")}</p>
          </div>
          {devOwners.length === 0 ? (
            <p className="text-sm">{t("web.signIn.dev.empty")}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {devOwners.map((owner) => (
                <li key={owner.id}>
                  <form action={signInAsDevOwner}>
                    <input type="hidden" name="ownerId" value={owner.id} />
                    <Button type="submit" variant="outline" className="w-full justify-between">
                      {t("web.signIn.dev.as", { name: owner.name })}
                      <span className="text-xs text-muted-foreground">
                        {t(`web.plan.names.${owner.plan}`)}
                      </span>
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </main>
  );
}
