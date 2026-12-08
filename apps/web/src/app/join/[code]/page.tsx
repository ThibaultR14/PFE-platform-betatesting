import { JOIN_SESSION_COOKIE, isInviteCode, openJoinSession } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { joinSecret } from "@/server/discord-oauth";
import { existingTester, getInvitation, type Invitation } from "@/server/invitation";
import { acceptInvitationAction, refuseInvitationAction } from "./actions";
import { CornerThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { robots: { index: false } };

const OUTCOMES = [
  "joined",
  "alreadyJoined",
  "optedOut",
  "refused",
  "hubFailed",
  "expired",
  "discordError",
  "sessionMismatch",
  "closed",
  "full",
  "notFound",
] as const;
type Outcome = (typeof OUTCOMES)[number];

/** Les issues qui invitent à recommencer la connexion. */
const RETRY: ReadonlySet<Outcome> = new Set([
  "hubFailed",
  "expired",
  "discordError",
  "sessionMismatch",
]);
const SUCCESS: ReadonlySet<Outcome> = new Set(["joined", "alreadyJoined", "refused"]);

function outcomeOf(value: string | string[] | undefined): Outcome | null {
  const v = Array.isArray(value) ? value[0] : value;
  return OUTCOMES.find((o) => o === v) ?? null;
}

function durationText(duration: Invitation["duration"]) {
  if (duration.count === 0) return t("web.join.duration.none");
  return t(duration.count === 1 ? "web.join.duration.one" : "web.join.duration.many", {
    count: duration.count,
    minutes: duration.minutesPerTest,
  });
}

/** Page publique du lien d'invitation testeur : présentation, connexion Discord, accord. */
export default async function JoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await params;
  if (!isInviteCode(code)) notFound();
  const invitation = await getInvitation(code);
  if (!invitation) notFound();

  const outcome = outcomeOf((await searchParams).etat);
  const raw = await openJoinSession(
    (await cookies()).get(JOIN_SESSION_COOKIE)?.value,
    joinSecret(),
  );
  const session = raw?.inviteCode === code ? raw : null;
  const tester = session ? await existingTester(invitation.id, session.discordUserId) : null;
  const open = invitation.status === "ACTIVE";

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-6 py-12">
      <CornerThemeToggle />
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium text-primary-text">{t("app.name")}</p>
        <h1 className="text-2xl font-semibold">
          {t("web.join.title", { campaign: invitation.name })}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("web.join.by", { owner: invitation.ownerName })}
        </p>
      </header>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <p className="whitespace-pre-line">{invitation.productDescription}</p>
          <p className="text-sm text-muted-foreground">
            {durationText(invitation.duration)}{" "}
            {invitation.deadline
              ? t("web.join.deadline", { date: formatDate(invitation.deadline) })
              : null}
          </p>
          {invitation.productUrl ? (
            <a
              href={invitation.productUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit text-sm font-medium text-primary-text underline-offset-4 hover:underline"
            >
              {t("web.join.product")}
            </a>
          ) : null}
        </CardContent>
      </Card>

      {outcome ? (
        <p
          role={SUCCESS.has(outcome) ? "status" : "alert"}
          data-testid="join-outcome"
          className={
            SUCCESS.has(outcome)
              ? "rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm"
              : "rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-sm text-destructive-text"
          }
        >
          {t(`web.join.outcome.${outcome}`)}
        </p>
      ) : null}

      {!open ? (
        <p role="status" data-testid="join-closed" className="rounded-lg border px-4 py-3 text-sm">
          {t(`web.join.closed.${invitation.status === "ACTIVE" ? "DONE" : invitation.status}`)}
        </p>
      ) : outcome && !RETRY.has(outcome) ? null : tester ? (
        <p role="status" className="text-sm">
          {t(
            tester.status === "OPTED_OUT"
              ? "web.join.outcome.optedOut"
              : "web.join.outcome.alreadyJoined",
          )}
        </p>
      ) : invitation.full ? (
        <p role="status" data-testid="join-full" className="rounded-lg border px-4 py-3 text-sm">
          {t("web.join.outcome.full")}
        </p>
      ) : session ? (
        <section className="flex flex-col gap-4" aria-labelledby="consent-title">
          <p className="text-sm text-muted-foreground">
            {t("web.join.connectedAs", { name: session.displayName })}
          </p>
          <HowItWorks />
          <h2 id="consent-title" className="text-lg font-semibold">
            {t("web.join.consent.title")}
          </h2>
          <p className="text-sm">{t("web.join.consent.data")}</p>
          <Link
            href="/confidentialite"
            className="w-fit text-sm text-primary-text underline-offset-4 hover:underline"
          >
            {t("web.join.consent.privacy")}
          </Link>
          <div className="flex flex-wrap gap-2">
            <form action={acceptInvitationAction.bind(null, code)}>
              <Button type="submit">{t("web.join.consent.accept")}</Button>
            </form>
            <form action={refuseInvitationAction.bind(null, code)}>
              <Button type="submit" variant="outline">
                {t("web.join.consent.refuse")}
              </Button>
            </form>
          </div>
        </section>
      ) : (
        <section className="flex flex-col gap-4">
          <HowItWorks />
          <div className="flex flex-col gap-2">
            <Button asChild size="lg" className="w-fit">
              {/* Lien et non bouton : la route redirige vers Discord. */}
              <a href={`/join/${code}/connect`}>
                {outcome && RETRY.has(outcome) ? t("web.join.retry") : t("web.join.connect")}
              </a>
            </Button>
            <p className="text-xs text-muted-foreground">{t("web.join.connectHint")}</p>
          </div>
        </section>
      )}
    </main>
  );
}

function HowItWorks() {
  const steps = ["step1", "step2", "step3", "step4"] as const;
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t("web.join.how.title")}</h2>
      <ol className="list-decimal pl-5 text-sm">
        {steps.map((step) => (
          <li key={step}>{t(`web.join.how.steps.${step}`)}</li>
        ))}
      </ol>
    </div>
  );
}
