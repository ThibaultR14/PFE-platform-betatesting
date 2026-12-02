import { getPrisma } from "@microbeta/db";

/*
 * Lectures des campagnes côté porteur. Chaque fonction prend l'id du porteur connecté
 * (`requireOwner().id`) et filtre dessus : un porteur ne voit jamais les données d'un autre,
 * même s'il devine un id de campagne.
 */

const campaignSummarySelect = { id: true, name: true, status: true, createdAt: true } as const;

/** Les campagnes du porteur, les plus récentes d'abord. */
export async function listOwnerCampaigns(ownerId: string) {
  return getPrisma().campaign.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: campaignSummarySelect,
  });
}

/** La campagne si elle appartient au porteur, sinon `null` (inexistante ou à un autre porteur). */
export async function getOwnerCampaign(ownerId: string, campaignId: string) {
  return getPrisma().campaign.findFirst({ where: { id: campaignId, ownerId } });
}
