import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { openTesterPage, testerLinkSecret } from "@/server/tester-page";
import { submitWebAnswersAction } from "./actions";
import { AnswerForm } from "./answer-form";
import { Done, Message } from "./messages";
import { CornerThemeToggle } from "@/components/theme-toggle";
import { Documents } from "./documents";

export const metadata: Metadata = {
  title: `${t("web.testerPage.title")} · ${t("app.name")}`,
  // Lien personnel : jamais indexé, jamais transmis à un autre site. Pas « no-referrer » : un
  // formulaire envoyé avant que la page soit interactive partirait sans origine, et Next le refuse.
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

/** Page web du testeur : répondre à tout un micro-test, depuis un lien du bot (Discord ou email). */
export default async function TesterPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await openTesterPage(decodeURIComponent(token), testerLinkSecret());

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-4 py-8 sm:px-6">
      <CornerThemeToggle />
      <p className="text-sm font-medium text-primary-text">{t("app.name")}</p>
      {page.status === "invalid" || page.status === "optedOut" || page.status === "notSent" ? (
        <Message
          title={t(`web.testerPage.${page.status}.title`)}
          body={t(`web.testerPage.${page.status}.body`)}
        />
      ) : page.status === "completed" ? (
        <Done {...page} />
      ) : (
        <>
          <header className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              {t("web.testerPage.context", {
                campaign: page.campaignName,
                number: page.microTest.number,
                count: page.microTest.count,
              })}
            </p>
            <h1 className="text-2xl font-semibold">{page.microTest.title}</h1>
            <p>{t("web.testerPage.hello", { name: page.testerName })}</p>
          </header>
          {page.microTest.instructions ? (
            <section className="flex flex-col gap-1 rounded-lg border bg-card px-4 py-3">
              <h2 className="text-sm font-medium">{t("web.testerPage.instructions")}</h2>
              <p className="text-sm whitespace-pre-line">{page.microTest.instructions}</p>
              {page.productUrl ? (
                <a
                  href={page.productUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-fit text-sm font-medium text-primary-text underline-offset-4 hover:underline"
                >
                  {t("web.testerPage.product")}
                </a>
              ) : null}
            </section>
          ) : null}
          {page.resources.length > 0 ? (
            <Documents token={decodeURIComponent(token)} resources={page.resources} />
          ) : null}
          <AnswerForm
            action={submitWebAnswersAction.bind(null, decodeURIComponent(token))}
            questions={page.questions}
            participationToken={page.emailTester?.participationToken ?? null}
          />
        </>
      )}
    </main>
  );
}
