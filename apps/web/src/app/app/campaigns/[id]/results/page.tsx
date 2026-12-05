import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DownloadIcon } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { Button } from "@/components/ui/button";
import { getCampaignResults } from "@/server/results";
import { requireOwner } from "@/server/session";
import { QuestionResultCard } from "./question-result";

export const metadata: Metadata = {
  title: `${t("web.campaign.tabs.results")} · ${t("app.name")}`,
};

/** Onglet Réponses : résultats question par question, micro-test par micro-test. */
export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireOwner();
  const now = new Date();
  const results = await getCampaignResults(owner.id, id);
  if (!results) notFound();

  return (
    <section className="flex max-w-3xl flex-col gap-6" aria-labelledby="results-title">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="results-title" className="text-xl font-semibold">
            {t("web.results.title")}
          </h2>
          <AutoRefresh renderedAt={now.toISOString()} />
        </div>
        <p className="max-w-prose text-sm text-muted-foreground">{t("web.results.intro")}</p>
      </div>

      {results.answerCount > 0 ? (
        <div className="flex flex-col gap-1">
          <Button asChild variant="outline" className="w-fit">
            {/* Lien de téléchargement : la route renvoie le fichier (Content-Disposition). */}
            <a href={`/app/campaigns/${id}/export`} download>
              <DownloadIcon aria-hidden />
              {t("web.results.export.button")}
            </a>
          </Button>
          <p className="text-xs text-muted-foreground">{t("web.results.export.hint")}</p>
        </div>
      ) : null}

      {results.answerCount === 0 ? (
        <p className="text-sm text-muted-foreground">{t("web.results.empty")}</p>
      ) : (
        results.microTests.map((mt, i) => (
          <section key={mt.id} className="flex flex-col gap-3" aria-labelledby={`mt-${mt.id}`}>
            <div className="flex flex-col gap-0.5">
              <h3 id={`mt-${mt.id}`} className="text-lg font-semibold">
                {i + 1}. {mt.title}
              </h3>
              {mt.archived ? (
                <p className="text-xs text-muted-foreground">
                  {t("web.results.microTestArchived")}
                </p>
              ) : null}
            </div>
            {mt.questions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("web.results.noQuestions")}</p>
            ) : (
              mt.questions.map((q) => <QuestionResultCard key={q.id} question={q} />)
            )}
          </section>
        ))
      )}
    </section>
  );
}
