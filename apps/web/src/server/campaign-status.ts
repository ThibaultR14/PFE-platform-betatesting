import {
  canAdd,
  isCampaignEditable,
  launchErrors,
  nextCampaignStatus,
  type CampaignAction,
  type CampaignStatus,
  type LaunchError,
  type RhythmInput,
} from "@microbeta/core";
import { getPrisma } from "@microbeta/db";
import { activeCampaignCount, ownerPlan } from "./quota";

/*
 * Lancement, pause, reprise et fin d'une campagne, et réglage de son rythme. Chaque fonction
 * prend l'id du porteur connecté et ne touche qu'à ses campagnes.
 */

export type StatusChangeOutcome =
  | { status: "changed"; campaignStatus: CampaignStatus }
  | { status: "notFound" }
  | { status: "notAllowed"; campaignStatus: CampaignStatus }
  | { status: "cannotLaunch"; errors: LaunchError[] }
  | { status: "quotaReached" };

/**
 * Applique `action` (lancer, pause, reprendre, terminer) si la transition est permise depuis le
 * statut actuel. Pour lancer, le corpus est vérifié (`core.launchErrors`) dans la même
 * transaction, campagne verrouillée : un double clic ou deux onglets ne lancent qu'une fois, et
 * le corpus vérifié est bien celui du lancement.
 *
 * Le lancement est aussi refusé (`quotaReached`) si le porteur a déjà autant de campagnes lancées
 * (actives ou en pause) que son offre le permet. Le porteur est verrouillé avant le comptage :
 * deux campagnes lancées en même temps ne dépassent pas la limite. La reprise ne compte pas : une
 * campagne en pause occupe déjà sa place.
 */
export async function changeCampaignStatus(
  ownerId: string,
  campaignId: string,
  action: CampaignAction,
  now: Date = new Date(),
): Promise<StatusChangeOutcome> {
  return getPrisma().$transaction(async (tx) => {
    const owned = await tx.campaign.findFirst({
      where: { id: campaignId, ownerId },
      select: { id: true },
    });
    if (!owned) return { status: "notFound" };
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaignId} FOR UPDATE`;

    const campaign = await tx.campaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { status: true, deadline: true },
    });
    const next = nextCampaignStatus(campaign.status, action);
    if (!next) return { status: "notAllowed", campaignStatus: campaign.status };

    if (action === "launch") {
      const microTests = await tx.microTest.findMany({
        where: { campaignId, archivedAt: null },
        orderBy: [{ position: "asc" }, { id: "asc" }],
        select: {
          title: true,
          archivedAt: true,
          questions: { select: { prompt: true, archivedAt: true } },
        },
      });
      const errors = launchErrors({ deadline: campaign.deadline, microTests }, now);
      if (errors.length > 0) return { status: "cannotLaunch", errors };

      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId} FOR UPDATE`;
      const [plan, launched] = await Promise.all([
        ownerPlan(ownerId, tx),
        activeCampaignCount(ownerId, tx),
      ]);
      if (!canAdd(plan, "activeCampaigns", launched)) return { status: "quotaReached" };
    }

    await tx.campaign.update({ where: { id: campaignId }, data: { status: next } });
    return { status: "changed", campaignStatus: next };
  });
}

export type RhythmUpdateOutcome = "saved" | "notFound" | "notEditable";

/**
 * Enregistre le rythme (déjà validé par `core.parseRhythmInput`). Refusé pour une campagne
 * terminée. Vaut pour les prochains envois : les assignments déjà planifiés gardent leur date.
 */
export async function updateRhythm(
  ownerId: string,
  campaignId: string,
  input: RhythmInput,
): Promise<RhythmUpdateOutcome> {
  const prisma = getPrisma();
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: { status: true },
  });
  if (!campaign) return "notFound";
  if (!isCampaignEditable(campaign.status)) return "notEditable";
  const { count } = await prisma.campaign.updateMany({
    where: { id: campaignId, ownerId, status: { not: "DONE" } },
    data: input,
  });
  return count === 1 ? "saved" : "notEditable";
}
