import { canAdd, UNCOUNTED_TESTER_STATUS } from "@microbeta/core";
import { Prisma, type PrismaClient } from "./generated/prisma/client";
import type { TesterSource } from "./generated/prisma/enums";

/**
 * - `created` : le testeur vient d'être créé, en `INVITED` ;
 * - `full` : la campagne a atteint la limite de testeurs de l'offre de son porteur ;
 * - `exists` : ce compte Discord est déjà testeur de la campagne (double clic simultané).
 */
export type RegisterTesterResult =
  { status: "created"; testerId: string } | { status: "full" } | { status: "exists" };

/**
 * Partagé par le site (lien d'invitation, #12) et le bot (bouton « Participer », #29) : un testeur
 * entre dans une campagne de la même façon, quelle que soit la voie.
 *
 * Crée le testeur en `INVITED`, sans `consentAt` (seul « J'accepte de participer » le renseigne),
 * si la campagne a encore de la place. La campagne est verrouillée (`FOR UPDATE`) pendant le
 * comptage : deux inscriptions simultanées ne dépassent pas la limite. L'offre est relue dans la
 * même transaction (elle peut changer par le webhook Stripe). Les désinscrits ne comptent pas.
 *
 * Ne vérifie pas le statut de la campagne ni un testeur existant : c'est à l'appelant, qui a un
 * message pour chaque cas. La contrainte unique `(campaignId, discordUserId)` tranche les courses.
 */
export async function registerTester(
  prisma: PrismaClient,
  {
    campaignId,
    discordUserId,
    displayName,
    source,
    email = null,
  }: {
    campaignId: string;
    discordUserId: string;
    displayName: string;
    source: TesterSource;
    /** Email facultatif, déjà validé (`core.parseTesterEmail`) : seul le lien d'invitation en a un. */
    email?: string | null;
  },
): Promise<RegisterTesterResult> {
  try {
    const testerId = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaignId} FOR UPDATE`;
      const { owner } = await tx.campaign.findUniqueOrThrow({
        where: { id: campaignId },
        select: { owner: { select: { plan: true } } },
      });
      const counted = await tx.tester.count({
        where: { campaignId, status: { not: UNCOUNTED_TESTER_STATUS } },
      });
      if (!canAdd(owner.plan, "testersPerCampaign", counted)) return null;
      const tester = await tx.tester.create({
        data: { campaignId, discordUserId, displayName, source, email, status: "INVITED" },
        select: { id: true },
      });
      return tester.id;
    });
    return testerId === null ? { status: "full" } : { status: "created", testerId };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { status: "exists" };
    }
    throw error;
  }
}
