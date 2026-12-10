import { durationSummary, type DurationSummary } from "@microbeta/core";
import type { PrismaClient } from "@microbeta/db";

/** Limite Discord du nombre de choix d'un menu de sélection. */
export const ANNOUNCE_PICK_MAX = 25;

/** Une campagne que ce compte Discord peut annoncer. */
export interface AnnounceableCampaign {
  id: string;
  name: string;
}

/**
 * Campagnes lancées (`ACTIVE`) dont le porteur est connecté au site avec ce compte Discord, les plus
 * récentes d'abord. Une campagne en pause, en brouillon ou terminée ne s'annonce pas : un clic sur
 * « Participer » serait refusé.
 */
export async function announceableCampaigns(
  prisma: PrismaClient,
  discordUserId: string,
): Promise<AnnounceableCampaign[]> {
  return prisma.campaign.findMany({
    where: { status: "ACTIVE", owner: { discordId: discordUserId } },
    select: { id: true, name: true },
    orderBy: { createdAt: "desc" },
    take: ANNOUNCE_PICK_MAX,
  });
}

export interface AnnounceRequest {
  campaignId: string;
  /** Le membre qui a tapé `/annonce-campagne` : il doit être le porteur de la campagne. */
  discordUserId: string;
  guildId: string;
  channelId: string;
}

/** De quoi écrire l'annonce. */
export interface Announcement {
  campaignId: string;
  campaignName: string;
  ownerName: string;
  productDescription: string;
  productUrl: string | null;
  deadline: Date | null;
  duration: DurationSummary;
}

/**
 * Enregistre le serveur et le salon de l'annonce sur la campagne (`discordGuildId`,
 * `announceChannelId`), puis renvoie de quoi l'écrire. `null` si la campagne n'est plus `ACTIVE`
 * ou si son porteur n'a pas ce compte Discord : rien n'est enregistré.
 *
 * La mise à jour est conditionnelle : la vérification et l'écriture ne font qu'une. Une nouvelle
 * annonce remplace le serveur et le salon de la précédente.
 */
export async function recordAnnouncement(
  prisma: PrismaClient,
  { campaignId, discordUserId, guildId, channelId }: AnnounceRequest,
): Promise<Announcement | null> {
  const { count } = await prisma.campaign.updateMany({
    where: { id: campaignId, status: "ACTIVE", owner: { discordId: discordUserId } },
    data: { discordGuildId: guildId, announceChannelId: channelId },
  });
  if (count === 0) return null;

  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: {
      name: true,
      productDescription: true,
      productUrl: true,
      deadline: true,
      owner: { select: { name: true } },
      microTests: {
        where: { archivedAt: null },
        select: { estimatedMinutes: true, archivedAt: true },
      },
    },
  });
  // Supprimée entre les deux requêtes.
  if (!campaign) return null;
  return {
    campaignId,
    campaignName: campaign.name,
    ownerName: campaign.owner.name,
    productDescription: campaign.productDescription,
    productUrl: campaign.productUrl,
    deadline: campaign.deadline,
    duration: durationSummary(campaign.microTests),
  };
}
