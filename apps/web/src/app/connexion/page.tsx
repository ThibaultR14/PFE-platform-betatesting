import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { safeCallbackPath } from "@/server/redirect";
import { getOwner } from "@/server/session";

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

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-primary">{t("app.name")}</p>
        <h1 className="text-2xl font-semibold">{t("web.signIn.title")}</h1>
        <p className="text-slate-500">{t("web.signIn.intro")}</p>
      </div>
      {error ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </p>
      ) : null}
      <form action={signInWithDiscord}>
        <button
          type="submit"
          className="w-full rounded-md bg-primary px-4 py-2.5 font-medium text-white transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {t("web.signIn.button")}
        </button>
      </form>
    </main>
  );
}
