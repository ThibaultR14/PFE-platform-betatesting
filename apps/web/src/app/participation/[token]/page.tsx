import {
  parseParticipationIntent,
  PARTICIPATION_INTENT_PARAM,
  participationPath,
  testerActionOutcome,
} from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import Link from "next/link";
import { StatusBadge } from "@/components/status-badge";
import { CornerThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, formatShortDateTime } from "@/lib/format";
import { openParticipation, type Participation } from "@/server/participation";
import { testerLinkSecret } from "@/server/tester-page";
import { acceptAction, changeAction, startNextAction } from "./actions";
import { FAILED_OUTCOMES, OUTCOME_PARAM, outcomeToShow } from "./outcome";
import { RequestCard } from "./request-card";
import { SubmitButton } from "./submit-button";

export const metadata: Metadata = {
  title: `${t("web.participation.title")} · ${t("app.name")}`,
  // Lien personnel : jamais indexé, jamais transmis à un autre site. Pas « no-referrer » : un
  // formulaire envoyé avant que la page soit interactive partirait sans origine, et Next le refuse.
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

/**
 * Page d'un testeur par email (#107) : accord, où il en est, et les options que le bot propose sous
 * ses messages Discord. L'ouvrir ne change rien, chaque action est un bouton.
 */
export default async function ParticipationPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const token = decodeURIComponent((await params).token);
  const query = await searchParams;
  const participation = await openParticipation(token, testerLinkSecret());

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-4 py-8 sm:px-6">
      <CornerThemeToggle />
      <p className="text-sm font-medium text-primary-text">{t("app.name")}</p>
      {!participation ? (
        <Message
          title={t("web.participation.invalid.title")}
          body={t("web.participation.invalid.body")}
        />
      ) : participation.testerStatus === "OPTED_OUT" ? (
        <Message
          title={t("web.participation.stopped.title")}
          body={t("web.participation.stopped.body", { campaign: participation.campaign.name })}
        />
      ) : (
        <>
          <header className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold">
              {t("web.participation.heading", { campaign: participation.campaign.name })}
            </h1>
            <p className="text-sm text-muted-foreground">
              {t("web.participation.by", { owner: participation.campaign.ownerName })}
            </p>
            <p>{t("web.participation.hello", { name: participation.testerName })}</p>
          </header>
          {participation.testerStatus === "INVITED" ? (
            <Consent token={token} participation={participation} />
          ) : (
            <Overview token={token} participation={participation} query={query} />
          )}
          <About campaign={participation.campaign} />
        </>
      )}
    </main>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-col gap-2" role="status" data-testid="participation-message">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-muted-foreground">{body}</p>
    </div>
  );
}

/** Avant l'accord : ce que la campagne demande, ce qu'on enregistre, et le choix. */
function Consent({ token, participation }: { token: string; participation: Participation }) {
  const { campaign } = participation;
  if (campaign.over) return <Notice text={t("web.participation.over")} />;
  const { count, minutesPerTest } = campaign.duration;
  return (
    <section aria-labelledby="consent-title" className="flex flex-col gap-3">
      <h2 id="consent-title" className="text-lg font-semibold">
        {t("web.participation.consent.title")}
      </h2>
      <p className="text-sm">
        {count === 0
          ? t("web.join.duration.none")
          : t(
              count === 1
                ? "web.participation.consent.durationOne"
                : "web.participation.consent.durationMany",
              { count, minutes: minutesPerTest },
            )}{" "}
        {campaign.deadline
          ? t("web.participation.consent.deadline", { date: formatDate(campaign.deadline) })
          : null}
      </p>
      <p className="text-sm">{t("web.participation.consent.data")}</p>
      <Link
        href="/confidentialite"
        className="w-fit text-sm text-primary-text underline-offset-4 hover:underline"
      >
        {t("web.participation.consent.privacy")}
      </Link>
      <div className="flex flex-wrap gap-2">
        <form action={acceptAction.bind(null, token)}>
          <SubmitButton size="lg">{t("web.participation.consent.accept")}</SubmitButton>
        </form>
        <form action={changeAction.bind(null, token, "stop")}>
          <SubmitButton size="lg" variant="outline">
            {t("web.participation.consent.refuse")}
          </SubmitButton>
        </form>
      </div>
    </section>
  );
}

/** Après l'accord : la demande du lien, où on en est, et les options. */
function Overview({
  token,
  participation,
  query,
}: {
  token: string;
  participation: Participation;
  query: Record<string, string | string[] | undefined>;
}) {
  const outcome = outcomeToShow(query[OUTCOME_PARAM], participation.testerStatus);
  const intent = parseParticipationIntent(query[PARTICIPATION_INTENT_PARAM]);
  return (
    <>
      {outcome ? (
        <p
          role={FAILED_OUTCOMES.has(outcome) ? "alert" : "status"}
          data-testid="participation-outcome"
          className={
            FAILED_OUTCOMES.has(outcome)
              ? "rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm"
              : "rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm"
          }
        >
          {t(`web.participation.outcome.${outcome}`)}
        </p>
      ) : null}
      {intent ? <RequestCard token={token} intent={intent} participation={participation} /> : null}
      <Progress token={token} participation={participation} />
      <Options token={token} participation={participation} />
    </>
  );
}

function Progress({ token, participation }: { token: string; participation: Participation }) {
  const { campaign, progress, current, testerStatus } = participation;
  const finished = progress.total > 0 && progress.remaining === 0;
  const stopped =
    !finished && !campaign.over && (testerStatus === "PAUSED" || testerStatus === "INACTIVE")
      ? testerStatus
      : null;
  return (
    <section aria-labelledby="progress-title">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="progress-title" className="text-lg font-semibold">
              {t("web.participation.progress.title")}
            </h2>
            <StatusBadge kind="tester" status={participation.testerStatus} />
          </div>
          <p className="text-sm" data-testid="participation-progress">
            {t("web.participation.progress.done", {
              completed: progress.completed,
              total: progress.total,
            })}
          </p>
          {stopped ? <p className="text-sm">{t(`web.participation.state.${stopped}`)}</p> : null}
          {current ? (
            <>
              <p className="text-sm">
                {t("web.participation.progress.current", { title: current.title })}
              </p>
              <Button asChild size="lg" className="w-fit">
                <Link href={current.href}>{t("web.participation.progress.resume")}</Link>
              </Button>
            </>
          ) : stopped ? null : (
            <p className="text-sm">{nextText(participation)}</p>
          )}
          {!current && participation.canStartNext ? (
            <form action={startNextAction.bind(null, token)}>
              <SubmitButton size="lg">{t("web.participation.progress.startNext")}</SubmitButton>
            </form>
          ) : null}
          <p className="text-sm text-muted-foreground">
            {campaign.deadline
              ? t("web.participation.progress.deadline", { date: formatDate(campaign.deadline) })
              : t("web.participation.progress.noDeadline")}
          </p>
        </CardContent>
      </Card>
    </section>
  );
}

/** Ce qui va se passer ensuite, quand aucun micro-test n'est en cours. */
function nextText({ campaign, progress, nextAt, canStartNext }: Participation): string {
  if (progress.total > 0 && progress.remaining === 0) {
    return t("web.participation.progress.allDone");
  }
  if (campaign.over) return t("web.participation.over");
  if (campaign.status === "PAUSED") return t("web.participation.campaignPaused");
  if (!nextAt)
    return t(canStartNext ? "web.testerPage.completed.tooLate" : "web.join.duration.none");
  return nextAt.getTime() <= Date.now()
    ? t("web.participation.progress.soon")
    : t("web.participation.progress.next", { date: formatShortDateTime(nextAt) });
}

/** Les options des boutons Discord. « Quitter » et la question passent par une carte de demande. */
function Options({ token, participation }: { token: string; participation: Participation }) {
  const may = (action: "pause" | "resume") =>
    testerActionOutcome(participation.testerStatus, action).kind === "change";
  return (
    <section aria-labelledby="options-title" className="flex flex-col gap-3">
      <h2 id="options-title" className="text-lg font-semibold">
        {t("web.participation.options.title")}
      </h2>
      <div className="flex flex-wrap gap-2">
        {(["pause", "resume"] as const).filter(may).map((action) => (
          <form key={action} action={changeAction.bind(null, token, action)}>
            <SubmitButton size="lg" variant="outline">
              {t(`web.participation.options.${action}`)}
            </SubmitButton>
          </form>
        ))}
        {participation.mayAsk ? (
          <Button asChild size="lg" variant="outline">
            <Link href={participationPath(token, "question")}>
              {t("web.participation.options.question")}
            </Link>
          </Button>
        ) : null}
        <Button asChild size="lg" variant="destructive">
          <Link href={participationPath(token, "stop")}>{t("web.participation.options.stop")}</Link>
        </Button>
      </div>
    </section>
  );
}

/** Rappel de la campagne, comme ℹ️ « Qui es-tu ? » dans Discord. */
function About({ campaign }: { campaign: Participation["campaign"] }) {
  return (
    <section aria-labelledby="about-title" className="flex flex-col gap-2">
      <h2 id="about-title" className="text-lg font-semibold">
        {t("web.participation.about")}
      </h2>
      <p className="text-sm whitespace-pre-line">{campaign.productDescription}</p>
      {campaign.productUrl ? (
        <a
          href={campaign.productUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-fit text-sm font-medium text-primary-text underline-offset-4 hover:underline"
        >
          {t("web.participation.product")}
        </a>
      ) : null}
    </section>
  );
}

function Notice({ text }: { text: string }) {
  return (
    <p role="status" className="rounded-lg border px-4 py-3 text-sm">
      {text}
    </p>
  );
}
