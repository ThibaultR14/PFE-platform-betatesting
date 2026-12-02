import { generateInviteCode, type CampaignInput } from "@microbeta/core";
import { getPrisma, Prisma } from "@microbeta/db";

/*
 * Campagnes côté porteur. Chaque fonction prend l'id du porteur connecté
 * (`requireOwner().id`) et filtre dessus : un porteur ne voit jamais les données d'un autre,
 * même s'il devine un id de campagne.
 */

/** Les campagnes du porteur, les plus récentes d'abord, avec leur nombre de testeurs. */
export async function listOwnerCampaigns(ownerId: string) {
  const campaigns = await getPrisma().campaign.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      status: true,
      deadline: true,
      createdAt: true,
      _count: { select: { testers: true } },
    },
  });
  return campaigns.map(({ _count, ...campaign }) => ({ ...campaign, testerCount: _count.testers }));
}

export type CampaignSummary = Awaited<ReturnType<typeof listOwnerCampaigns>>[number];

/** La campagne si elle appartient au porteur, sinon `null` (inexistante ou à un autre porteur). */
export async function getOwnerCampaign(ownerId: string, campaignId: string) {
  return getPrisma().campaign.findFirst({ where: { id: campaignId, ownerId } });
}

/** Nombre d'essais si le code d'invitation tiré existe déjà (≈ 6,6·10^11 codes possibles). */
export const INVITE_CODE_ATTEMPTS = 5;

function isInviteCodeConflict(error: unknown): boolean {
  // Prisma 7 + adapter pg : la colonne en cause est dans `meta`, sous une forme qui varie.
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002" &&
    JSON.stringify(error.meta ?? {}).includes("inviteCode")
  );
}

/**
 * Crée une campagne en brouillon (`DRAFT`) pour le porteur, avec un code d'invitation unique.
 * La contrainte unique de la BDD tranche : en cas de collision, un nouveau code est tiré.
 */
export async function createCampaign(
  ownerId: string,
  input: CampaignInput,
  newInviteCode: () => string = generateInviteCode,
) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await getPrisma().campaign.create({
        data: { ...input, ownerId, inviteCode: newInviteCode() },
        select: { id: true, inviteCode: true, status: true },
      });
    } catch (error) {
      if (attempt >= INVITE_CODE_ATTEMPTS || !isInviteCodeConflict(error)) throw error;
    }
  }
}
