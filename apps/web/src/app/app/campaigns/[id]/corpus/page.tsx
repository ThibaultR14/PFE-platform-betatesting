import { durationSummary } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { QuotaMeter } from "@/components/quota";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { getOwnerCampaign } from "@/server/campaigns";
import { getOwnerCorpus } from "@/server/microtests";
import { ownerQuotas } from "@/server/quota";
import { requireOwner } from "@/server/session";
import { splitSummary } from "@/server/split";
import { CorpusEditor } from "./corpus-editor";
import { GenerateDialog } from "./generate-dialog";
import { ImportDialog } from "./import-dialog";
import { SplitDialog } from "./split-dialog";

// La génération et le découpage par l'IA (server actions de cette page) peuvent durer une minute.
export const maxDuration = 120;

export const metadata: Metadata = { title: `${t("web.corpus.title")} · ${t("app.name")}` };

export default async function CorpusPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireOwner();
  const [campaign, corpus, split, quotas] = await Promise.all([
    getOwnerCampaign(owner.id, id),
    getOwnerCorpus(owner.id, id),
    splitSummary(owner.id, id),
    ownerQuotas(owner),
  ]);
  if (!campaign || !corpus || !split) notFound();

  const { count, totalMinutes } = durationSummary(corpus.active);
  const summary =
    count === 0
      ? t("web.corpus.summary.none")
      : t(count === 1 ? "web.corpus.summary.one" : "web.corpus.summary.many", {
          count,
          total: totalMinutes,
        });

  const addButton = (variant: "default" | "outline") => (
    <Button asChild variant={variant}>
      <Link href={`/app/campaigns/${id}/corpus/nouveau`}>
        <PlusIcon aria-hidden />
        {t("web.corpus.add")}
      </Link>
    </Button>
  );

  return (
    <section className="flex max-w-3xl flex-col gap-6" aria-labelledby="corpus-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="corpus-title" className="text-xl font-semibold">
            {t("web.corpus.title")}
          </h2>
          <p className="text-sm text-muted-foreground" data-testid="corpus-summary">
            {summary}
          </p>
        </div>
        {count > 0 ? (
          <div className="flex flex-wrap gap-2">
            <GenerateDialog
              campaignId={id}
              productDescription={campaign.productDescription}
              plan={owner.plan}
              replaceCount={count}
            />
            <SplitDialog campaignId={id} summary={split} plan={owner.plan} />
            {addButton("default")}
          </div>
        ) : null}
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">{t("web.corpus.intro")}</p>
      <QuotaMeter
        status={quotas.aiGenerations}
        plan={owner.plan}
        hint={t("web.quota.aiResetsOn", { date: formatDate(quotas.aiResetsAt) })}
        className="max-w-sm"
      />

      {count === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-2">
            <p>{t("web.corpus.empty")}</p>
            <div className="flex flex-wrap gap-2">
              <GenerateDialog
                campaignId={id}
                productDescription={campaign.productDescription}
                plan={owner.plan}
              />
              <ImportDialog campaignId={id} plan={owner.plan} />
              {addButton("outline")}
            </div>
          </CardContent>
        </Card>
      ) : (
        <CorpusEditor campaignId={id} microTests={corpus.active} />
      )}

      {corpus.archived.length > 0 ? (
        <div className="flex flex-col gap-2" data-testid="archived-list">
          <h3 className="font-medium">{t("web.corpus.archived.title")}</h3>
          <p className="text-sm text-muted-foreground">{t("web.corpus.archived.hint")}</p>
          <ul className="flex flex-col divide-y rounded-lg border">
            {corpus.archived.map((mt) => (
              <li key={mt.id} className="flex flex-wrap justify-between gap-2 px-4 py-2 text-sm">
                <span>{mt.title}</span>
                <span className="text-muted-foreground">
                  {mt.archivedAt
                    ? t("web.corpus.archived.item", { date: formatDate(mt.archivedAt) })
                    : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
