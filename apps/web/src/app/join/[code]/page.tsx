import { JOIN_SESSION_COOKIE, isInviteCode, openJoinSession } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { joinSecret } from "@/server/discord-oauth";
import { emailSignupEnabled } from "@/server/email-signup";
import { existingTester, getInvitation, type Invitation } from "@/server/invitation";
import { acceptInvitationAction, signUpByEmailAction } from "./actions";
import { ConsentForm } from "./consent-form";
import { EmailSignupForm } from "./email-signup-form";
import { CornerThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = { robots: { index: false } };

const OUTCOMES = [
  "emailSent",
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
const SUCCESS: ReadonlySet<Outcome> = new Set(["emailSent", "joined", "alreadyJoined", "refused"]);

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

/**
 * Page publique du lien d'invitation testeur : présentation, choix de Discord ou de l'email, puis
 * accord (dans Discord pour l'un, sur la page liée dans le mail de confirmation pour l'autre).
 */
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
      ) : outcome === "emailSent" ? (
        <Link
          href={`/join/${code}`}
          className="w-fit text-sm text-primary-text underline-offset-4 hover:underline"
        >
          {t("web.join.signUpAgain")}
        </Link>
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
          <HowItWorks channel="discord" />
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
          <ConsentForm inviteCode={code} acceptAction={acceptInvitationAction.bind(null, code)} />
        </section>
      ) : (
        <ChannelChoice code={code} retry={outcome !== null} />
      )}
    </main>
  );
}

/** Discord ou email (#107). Sans l'email (`TESTER_EMAIL_SIGNUP="off"`), seulement Discord. */
function ChannelChoice({ code, retry }: { code: string; retry: boolean }) {
  const connect = (
    <div className="flex flex-col gap-2">
      <Button asChild size="lg" className="w-fit">
        {/* Lien et non bouton : la route redirige vers Discord. */}
        <a href={`/join/${code}/connect`}>{retry ? t("web.join.retry") : t("web.join.connect")}</a>
      </Button>
      <p className="text-xs text-muted-foreground">{t("web.join.connectHint")}</p>
    </div>
  );
  if (!emailSignupEnabled()) {
    return (
      <section className="flex flex-col gap-4">
        <HowItWorks channel="discord" />
        {connect}
      </section>
    );
  }
  return (
    <>
      <HowItWorks channel="any" />
      <section aria-labelledby="channels-title" className="flex flex-col gap-4">
        <h2 id="channels-title" className="text-lg font-semibold">
          {t("web.join.channels.title")}
        </h2>
        <Channel channel="discord">{connect}</Channel>
        <Channel channel="email">
          <EmailSignupForm action={signUpByEmailAction.bind(null, code)} />
        </Channel>
      </section>
    </>
  );
}

function Channel({ channel, children }: { channel: "discord" | "email"; children: ReactNode }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">{t(`web.join.channels.${channel}.title`)}</h3>
          <p className="text-sm text-muted-foreground">{t(`web.join.channels.${channel}.body`)}</p>
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

function HowItWorks({ channel }: { channel: "any" | "discord" }) {
  const steps = ["step1", "step2", "step3", "step4"] as const;
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{t("web.join.how.title")}</h2>
      <ol className="list-decimal pl-5 text-sm">
        {steps.map((step) => (
          <li key={step}>{t(`web.join.how.${channel}.${step}`)}</li>
        ))}
      </ol>
    </div>
  );
}
