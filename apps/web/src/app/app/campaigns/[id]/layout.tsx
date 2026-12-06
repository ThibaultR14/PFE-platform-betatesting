import { t } from "@microbeta/i18n";
import { ArrowLeftIcon } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/status-badge";
import { getOwnerCampaign } from "@/server/campaigns";
import { requireOwner } from "@/server/session";
import { CampaignActions } from "./campaign-actions";
import { CampaignTabs } from "./campaign-tabs";

/** En-tête et onglets d'une campagne. 404 si elle n'existe pas ou n'est pas au porteur. */
export default async function CampaignLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const owner = await requireOwner();
  const campaign = await getOwnerCampaign(owner.id, id);
  if (!campaign) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Link
          href="/app/campaigns"
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-4" />
          {t("web.campaign.back")}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold">{campaign.name}</h1>
            <StatusBadge kind="campaign" status={campaign.status} />
          </div>
          <CampaignActions campaignId={campaign.id} status={campaign.status} plan={owner.plan} />
        </div>
        <CampaignTabs campaignId={campaign.id} />
      </div>
      {children}
    </div>
  );
}
