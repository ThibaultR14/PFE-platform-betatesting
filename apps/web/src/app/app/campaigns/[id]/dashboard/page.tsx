import { completionPercent, quotaStatus } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { QuotaMeter } from "@/components/quota";
import { StatusBadge } from "@/components/status-badge";
import { TESTER_STATUSES } from "@/components/status";
import { Card, CardContent } from "@/components/ui/card";
import { getCampaignProgress } from "@/server/progress";
import { testerCount } from "@/server/quota";
import { requireOwner } from "@/server/session";
import { ProgressMatrix } from "./progress-matrix";

export const metadata: Metadata = {
  title: `${t("web.campaign.tabs.dashboard")} · ${t("app.name")}`,
};

/** Tableau de bord : taux de complétion et progression de chaque testeur, actualisés toutes les 30 s. */
export default async function DashboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const owner = await requireOwner();
  const now = new Date();
  const progress = await getCampaignProgress(owner.id, id, now);
  if (!progress) notFound();
  const testerQuota = quotaStatus(owner.plan, "testersPerCampaign", await testerCount(id));

  const percent = completionPercent(progress.completion.rate);
  const testerTotal = progress.rows.length;

  return (
    <section className="flex flex-col gap-6" aria-labelledby="dashboard-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="dashboard-title" className="text-xl font-semibold">
          {t("web.dashboard.title")}
        </h2>
        <AutoRefresh renderedAt={now.toISOString()} />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">{t("web.dashboard.completion.label")}</p>
            <p className="text-3xl font-semibold tabular-nums" data-testid="completion-rate">
              {percent === null
                ? t("web.dashboard.completion.none")
                : t("web.dashboard.completion.value", { percent })}
            </p>
            <p className="text-xs text-muted-foreground">
              {percent === null
                ? t("web.dashboard.completion.noneDetail")
                : t("web.dashboard.completion.detail", {
                    completed: progress.completion.completed,
                    expected: progress.completion.expected,
                  })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-2">
            <p className="text-sm text-muted-foreground">
              {t("web.dashboard.testers.label")} ·{" "}
              {t("web.dashboard.testers.total", { count: testerTotal })}
            </p>
            <ul className="flex flex-wrap gap-2" data-testid="tester-counts">
              {TESTER_STATUSES.filter((s) => progress.testerCounts[s]).map((status) => (
                <li key={status} className="flex items-center gap-1 text-sm tabular-nums">
                  <StatusBadge kind="tester" status={status} />
                  {progress.testerCounts[status]}
                </li>
              ))}
            </ul>
            <QuotaMeter
              status={testerQuota}
              plan={owner.plan}
              hint={t("web.quota.testersHint")}
              className="mt-auto pt-2"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">{t("web.dashboard.late.label")}</p>
            <p className="text-3xl font-semibold tabular-nums">{progress.lateCount}</p>
            <p className="text-xs text-muted-foreground">
              {progress.lateCount === 0
                ? t("web.dashboard.late.none")
                : t(
                    progress.lateCount === 1 ? "web.dashboard.late.one" : "web.dashboard.late.many",
                    {
                      count: progress.lateCount,
                    },
                  )}
            </p>
          </CardContent>
        </Card>
      </div>

      {testerTotal === 0 ? (
        <p className="text-sm text-muted-foreground">{t("web.dashboard.empty")}</p>
      ) : progress.microTests.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("web.dashboard.noMicroTests")}</p>
      ) : (
        <ProgressMatrix campaignId={id} progress={progress} />
      )}
    </section>
  );
}
