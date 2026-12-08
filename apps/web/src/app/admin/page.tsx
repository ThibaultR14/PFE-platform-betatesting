import { t } from "@microbeta/i18n";
import { ArrowLeftIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate, formatInteger, formatMonth, formatTime, formatUsd } from "@/lib/format";
import { adminTotals, aiCostsByMonth, recentFailedSends } from "@/server/admin";
import { requireAdmin } from "@/server/session";
import { EraseSection } from "./erase-section";
import { CornerThemeToggle } from "@/components/theme-toggle";

export const metadata: Metadata = {
  title: `${t("web.admin.title")} · ${t("app.name")}`,
  robots: { index: false },
};

function Stat({
  label,
  value,
  detail,
  testId,
}: {
  label: string;
  value: string;
  detail: string;
  testId: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-1">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="text-3xl font-semibold tabular-nums" data-testid={testId}>
          {value}
        </p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  );
}

const th = "px-4 py-3 font-medium";
const num = "px-4 py-3 text-right tabular-nums";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Page admin : coûts IA (total, mois, par porteur), envois échoués et suppression RGPD des données
 * d'un testeur. 404 pour un non-admin.
 */
export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAdmin();
  const discordQuery = first((await searchParams).discord);
  const [totals, months, failed] = await Promise.all([
    adminTotals(),
    aiCostsByMonth(),
    recentFailedSends(),
  ]);

  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-8">
      <CornerThemeToggle />
      <header className="flex flex-col gap-3">
        <Link
          href="/app"
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          {t("web.admin.back")}
        </Link>
        <h1 className="text-2xl font-semibold">{t("web.admin.title")}</h1>
        <p className="text-muted-foreground">{t("web.admin.subtitle")}</p>
      </header>

      <section aria-label={t("web.admin.totals.label")} className="grid gap-4 sm:grid-cols-3">
        <Stat
          label={t("web.admin.totals.cost")}
          value={formatUsd(totals.costUsd)}
          detail={t("web.admin.totals.costDetail", { calls: formatInteger(totals.calls) })}
          testId="admin-total-cost"
        />
        <Stat
          label={t("web.admin.totals.month")}
          value={formatUsd(totals.monthCostUsd)}
          detail={t("web.admin.totals.monthDetail", { calls: formatInteger(totals.monthCalls) })}
          testId="admin-month-cost"
        />
        <Stat
          label={t("web.admin.totals.failed")}
          value={formatInteger(totals.failedSends)}
          detail={t("web.admin.totals.failedDetail", {
            count: totals.failedSendsRecent,
            days: totals.failedRecentDays,
          })}
          testId="admin-failed-count"
        />
      </section>

      <section aria-labelledby="costs-title" className="flex flex-col gap-3">
        <h2 id="costs-title" className="text-xl font-semibold">
          {t("web.admin.costs.title")}
        </h2>
        {months.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("web.admin.costs.empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border shadow-sm">
            <table className="w-full text-sm" data-testid="admin-costs">
              <thead className="bg-card text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className={th}>
                    {t("web.admin.costs.columns.owner")}
                  </th>
                  <th scope="col" className={th}>
                    {t("web.admin.costs.columns.plan")}
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    {t("web.admin.costs.columns.operations")}
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    {t("web.admin.costs.columns.calls")}
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    {t("web.admin.costs.columns.tokens")}
                  </th>
                  <th scope="col" className={`${th} text-right`}>
                    {t("web.admin.costs.columns.cost")}
                  </th>
                </tr>
              </thead>
              {months.map((month) => (
                <tbody key={month.month} className="divide-y border-t">
                  <tr className="bg-muted/60 font-medium" data-testid="admin-month-row">
                    <th scope="rowgroup" colSpan={2} className="px-4 py-2 text-left">
                      {formatMonth(month.month)} · {t("web.admin.costs.monthTotal")}
                    </th>
                    <td className={num}>{formatInteger(month.operations)}</td>
                    <td className={num}>{formatInteger(month.calls)}</td>
                    <td className={num} />
                    <td className={num}>{formatUsd(month.costUsd)}</td>
                  </tr>
                  {month.owners.map((owner) => (
                    <tr key={owner.ownerId}>
                      <th scope="row" className="px-4 py-3 pl-8 text-left font-normal">
                        {owner.ownerName}
                      </th>
                      <td className="px-4 py-3">{t(`web.plan.names.${owner.plan}`)}</td>
                      <td className={num}>{formatInteger(owner.operations)}</td>
                      <td className={num}>{formatInteger(owner.calls)}</td>
                      <td className={`${num} text-muted-foreground`}>
                        {t("web.admin.costs.tokens", {
                          input: formatInteger(owner.inputTokens),
                          output: formatInteger(owner.outputTokens),
                        })}
                      </td>
                      <td className={num}>{formatUsd(owner.costUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="failed-title" className="flex flex-col gap-3">
        <h2 id="failed-title" className="text-xl font-semibold">
          {t("web.admin.failed.title")}
        </h2>
        {failed.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("web.admin.failed.empty")}</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border shadow-sm">
            <table className="w-full text-sm" data-testid="admin-failed">
              <thead className="bg-card text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className={th}>
                    {t("web.admin.failed.columns.date")}
                  </th>
                  <th scope="col" className={th}>
                    {t("web.admin.failed.columns.kind")}
                  </th>
                  <th scope="col" className={th}>
                    {t("web.admin.failed.columns.campaign")}
                  </th>
                  <th scope="col" className={th}>
                    {t("web.admin.failed.columns.owner")}
                  </th>
                  <th scope="col" className={th}>
                    {t("web.admin.failed.columns.error")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {failed.map((row) => (
                  <tr key={row.id}>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground tabular-nums">
                      {formatDate(row.createdAt)} {formatTime(row.createdAt)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {t(`web.admin.failed.kinds.${row.kind}`)}
                    </td>
                    <td className="px-4 py-3">{row.campaignName}</td>
                    <td className="px-4 py-3">{row.ownerName}</td>
                    <td className="px-4 py-3 font-mono text-xs break-words text-destructive-text">
                      {row.error ?? t("web.admin.failed.noError")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EraseSection query={discordQuery} />
    </main>
  );
}
