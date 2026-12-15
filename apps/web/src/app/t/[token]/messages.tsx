import { participationPath } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import Link from "next/link";
import { formatShortDateTime } from "@/lib/format";
import { startNextAction } from "@/app/participation/[token]/actions";
import { SubmitButton } from "@/app/participation/[token]/submit-button";
import type { CompletedMicroTest } from "@/server/tester-page";

/** Message plein écran (lien invalide, pas encore ouvert, désinscrit…). */
export function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col gap-2" role="status" data-testid="tester-page-message">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-muted-foreground">{body}</p>
    </div>
  );
}

/** Vers les options d'un testeur par email (#107) : pause, question, arrêt. */
export function ParticipationLink({ token }: { token: string }) {
  return (
    <Link
      href={participationPath(token)}
      className="w-fit text-sm text-primary-text underline-offset-4 hover:underline"
    >
      {t("web.testerPage.participation")}
    </Link>
  );
}

/**
 * Micro-test terminé : merci, et la date du suivant s'il y en a un. Un testeur par email peut
 * commencer le suivant tout de suite ; sur Discord, c'est un bouton du bot.
 */
export function Done({ emailTester, ...next }: CompletedMicroTest) {
  return (
    <>
      <Message
        title={t("web.testerPage.completed.title")}
        body={`${t("web.testerPage.completed.body")} ${whatNext({ emailTester, ...next })}`}
      />
      {emailTester?.canStartNext ? (
        <form action={startNextAction.bind(null, emailTester.participationToken)}>
          <SubmitButton size="lg">{t("web.testerPage.completed.startNext")}</SubmitButton>
        </form>
      ) : null}
      {emailTester ? <ParticipationLink token={emailTester.participationToken} /> : null}
    </>
  );
}

function whatNext({ nextAt, nextStarted, emailTester }: CompletedMicroTest): string {
  if (nextStarted) return t("web.testerPage.completed.started");
  if (nextAt) {
    return t(
      emailTester ? "web.testerPage.completed.nextByEmail" : "web.testerPage.completed.next",
      { date: formatShortDateTime(nextAt) },
    );
  }
  return emailTester?.canStartNext
    ? t("web.testerPage.completed.tooLate")
    : t("web.testerPage.completed.last");
}
