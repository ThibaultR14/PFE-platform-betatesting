import { t } from "@microbeta/i18n";
import { ArrowLeftIcon, ClockIcon, InfoIcon, PencilIcon, PlusIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getOwnerMicroTest } from "@/server/questions";
import { requireOwner } from "@/server/session";
import { MicroTestDialog } from "../microtest-dialog";
import { BankDialog } from "./bank-dialog";
import { QuestionDialog } from "./question-dialog";
import { QuestionList } from "./question-list";
import { QuestionTypeLabel } from "./question-type";
import { ResourceSection } from "./resource-section";

export const metadata: Metadata = { title: `${t("web.questions.title")} · ${t("app.name")}` };

/** Un micro-test et l'éditeur de ses questions. 404 s'il est archivé ou n'est pas au porteur. */
export default async function MicroTestPage({
  params,
}: {
  params: Promise<{ id: string; microTestId: string }>;
}) {
  const { id: campaignId, microTestId } = await params;
  const owner = await requireOwner();
  const data = await getOwnerMicroTest(owner.id, campaignId, microTestId);
  if (!data) notFound();
  const { microTest, active, archived, resources } = data;

  const count = active.length;
  const summary =
    count === 0
      ? t("web.questions.summary.none")
      : t(count === 1 ? "web.questions.summary.one" : "web.questions.summary.many", { count });

  const actions = (
    <div className="flex flex-wrap gap-2">
      <QuestionDialog
        campaignId={campaignId}
        microTestId={microTestId}
        trigger={
          <Button>
            <PlusIcon aria-hidden />
            {t("web.questions.add")}
          </Button>
        }
      />
      <BankDialog campaignId={campaignId} microTestId={microTestId} />
    </div>
  );

  return (
    <section className="flex max-w-3xl flex-col gap-6" aria-labelledby="microtest-title">
      <div className="flex flex-col gap-2">
        <Link
          href={`/app/campaigns/${campaignId}/corpus`}
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          {t("web.questions.back")}
        </Link>
        <h2 id="microtest-title" className="text-xl font-semibold">
          {microTest.title}
        </h2>
        <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ClockIcon aria-hidden className="size-4" />
            {t("web.corpus.card.minutes", { minutes: microTest.estimatedMinutes })}
          </span>
          <span data-testid="questions-summary">{summary}</span>
        </p>
      </div>

      <div
        className="flex flex-wrap items-start justify-between gap-3 rounded-lg border bg-card px-4 py-3"
        data-testid="microtest-instructions"
      >
        <div className="flex max-w-prose min-w-0 flex-col gap-1">
          <p className="text-xs font-medium text-muted-foreground">
            {t("web.questions.instructions.title")}
          </p>
          <p
            className={
              microTest.instructions
                ? "text-sm whitespace-pre-line"
                : "text-sm text-muted-foreground"
            }
          >
            {microTest.instructions ?? t("web.questions.instructions.empty")}
          </p>
        </div>
        <MicroTestDialog
          campaignId={campaignId}
          microTest={{
            id: microTest.id,
            title: microTest.title,
            instructions: microTest.instructions,
            estimatedMinutes: microTest.estimatedMinutes,
          }}
          trigger={
            <Button variant="outline" size="sm">
              <PencilIcon aria-hidden />
              {t("web.questions.instructions.edit")}
            </Button>
          }
        />
      </div>

      <ResourceSection campaignId={campaignId} microTestId={microTestId} resources={resources} />

      {microTest.sentCount > 0 ? (
        <p className="flex gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
          <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-primary-text" />
          {t("web.questions.sentNotice")}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-prose text-sm text-muted-foreground">{t("web.questions.intro")}</p>
        {count > 0 ? actions : null}
      </div>

      {count === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-2">
            <p>{t("web.questions.empty")}</p>
            {actions}
          </CardContent>
        </Card>
      ) : (
        <QuestionList campaignId={campaignId} microTestId={microTestId} questions={active} />
      )}

      {archived.length > 0 ? (
        <div className="flex flex-col gap-2" data-testid="archived-questions">
          <h3 className="font-medium">{t("web.questions.archived.title")}</h3>
          <p className="text-sm text-muted-foreground">{t("web.questions.archived.hint")}</p>
          <ul className="flex flex-col divide-y rounded-lg border">
            {archived.map((q) => (
              <li key={q.id} className="flex flex-wrap justify-between gap-2 px-4 py-2 text-sm">
                <span>{q.prompt}</span>
                <span className="text-muted-foreground">
                  <QuestionTypeLabel type={q.type} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
