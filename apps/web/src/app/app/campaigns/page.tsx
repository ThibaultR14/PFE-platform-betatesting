import { t } from "@microbeta/i18n";
import type { Metadata } from "next";
import Link from "next/link";
import { QuotaMeter } from "@/components/quota";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/format";
import { listOwnerCampaigns } from "@/server/campaigns";
import { ownerQuotas } from "@/server/quota";
import { requireOwner } from "@/server/session";

export const metadata: Metadata = { title: `${t("web.campaigns.title")} · ${t("app.name")}` };

export default async function CampaignsPage() {
  const owner = await requireOwner();
  const [campaigns, quotas] = await Promise.all([listOwnerCampaigns(owner.id), ownerQuotas(owner)]);

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t("web.campaigns.title")}</h1>
        {campaigns.length > 0 ? (
          <Button asChild>
            <Link href="/app/campaigns/new">{t("web.campaigns.new")}</Link>
          </Button>
        ) : null}
      </div>

      <section
        aria-label={t("web.quota.title")}
        className="grid gap-4 rounded-lg border bg-card p-4 shadow-sm sm:grid-cols-2"
      >
        <QuotaMeter status={quotas.activeCampaigns} plan={owner.plan} />
        <QuotaMeter
          status={quotas.aiGenerations}
          plan={owner.plan}
          hint={t("web.quota.aiResetsOn", { date: formatDate(quotas.aiResetsAt) })}
        />
      </section>

      {campaigns.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 py-4">
            <p className="font-medium">{t("web.campaigns.empty")}</p>
            <p className="max-w-prose text-muted-foreground">{t("web.campaigns.emptyHint")}</p>
            <Button asChild>
              <Link href="/app/campaigns/new">{t("web.campaigns.new")}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-lg border shadow-sm">
          <table className="w-full text-sm">
            <thead className="bg-card text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("web.campaigns.columns.name")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("web.campaigns.columns.status")}
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  {t("web.campaigns.columns.testers")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("web.campaigns.columns.deadline")}
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  {t("web.campaigns.columns.createdAt")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {campaigns.map((campaign) => (
                <tr key={campaign.id} data-testid="campaign-row">
                  <th scope="row" className="px-4 py-3 text-left font-medium">
                    <Link href={`/app/campaigns/${campaign.id}`} className="hover:underline">
                      {campaign.name}
                    </Link>
                  </th>
                  <td className="px-4 py-3">
                    <StatusBadge kind="campaign" status={campaign.status} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{campaign.testerCount}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {campaign.deadline
                      ? formatDate(campaign.deadline)
                      : t("web.campaigns.noDeadline")}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {formatDate(campaign.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
