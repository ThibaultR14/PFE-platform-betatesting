import { participationPath, testerActionOutcome, type ParticipationIntent } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Participation } from "@/server/participation";
import { askAction, changeAction } from "./actions";
import { QuestionForm } from "./question-form";
import { SubmitButton } from "./submit-button";

/**
 * Ce que demande le lien d'un email (`?action=pause`…), en haut de la page. Le lien seul ne fait
 * rien : c'est le bouton de cette carte qui agit. Rien ne s'affiche si la demande n'a plus de sens,
 * sauf une phrase pour une pause ou une reprise déjà faite.
 */
export function RequestCard({
  token,
  intent,
  participation,
}: {
  token: string;
  intent: ParticipationIntent;
  participation: Participation;
}) {
  if (intent === "question") {
    if (!participation.mayAsk) return null;
    return (
      <RequestSection
        title={t("web.participation.question.title", { owner: participation.campaign.ownerName })}
      >
        <QuestionForm token={token} action={askAction.bind(null, token)} />
      </RequestSection>
    );
  }

  if (testerActionOutcome(participation.testerStatus, intent).kind !== "change") {
    if (intent === "stop") return null;
    return (
      <p role="status" data-testid="participation-request" className="text-sm">
        {t(`web.participation.confirm.unavailable.${intent}`)}
      </p>
    );
  }
  return (
    <RequestSection title={t(`web.participation.confirm.${intent}.title`)}>
      <p className="text-sm">{t(`web.participation.confirm.${intent}.body`)}</p>
      <div className="flex flex-wrap gap-2">
        <form action={changeAction.bind(null, token, intent)}>
          <SubmitButton size="lg" variant={intent === "stop" ? "destructive" : "default"}>
            {t(`web.participation.confirm.${intent}.submit`)}
          </SubmitButton>
        </form>
        <Button asChild size="lg" variant="outline">
          <Link href={participationPath(token)}>{t("web.participation.confirm.cancel")}</Link>
        </Button>
      </div>
    </RequestSection>
  );
}

function RequestSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby="request-title" data-testid="participation-request">
      <Card>
        <CardContent className="flex flex-col gap-3">
          <h2 id="request-title" className="text-lg font-semibold">
            {title}
          </h2>
          {children}
        </CardContent>
      </Card>
    </section>
  );
}
