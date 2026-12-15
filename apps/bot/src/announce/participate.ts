import type { CampaignStatus } from "@microbeta/core";
import { registerTester, type PrismaClient } from "@microbeta/db";
import { enqueue, type JobSender } from "@microbeta/jobs";

export interface ParticipateRequest {
  campaignId: string;
  discordUserId: string;
  /** Nom affiché Discord du membre : le `displayName` du testeur. */
  displayName: string;
}

interface CampaignNames {
  campaignName: string;
  ownerName: string;
}

/**
 * Résultat d'un clic sur « Participer » :
 * - `joined` : testeur créé (`GUILD`, `INVITED`), accueil placé ;
 * - `alreadyInvited` : déjà inscrit, accord pas encore donné. L'accueil est replacé : il part si
 *   l'envoi précédent avait échoué (messages privés fermés), rien sinon (`send-welcome` sans doublon) ;
 * - `alreadyJoined` : accord déjà donné ;
 * - `optedOut` : a quitté la campagne avec `/stop`, pas de réinscription ;
 * - `full` : limite de testeurs de l'offre du porteur atteinte ;
 * - `closed` : campagne pas `ACTIVE` (en pause, terminée) ;
 * - `unknownCampaign` : campagne supprimée.
 */
export type ParticipateResult =
  | { status: "unknownCampaign" }
  | ({
      status: "joined" | "alreadyInvited" | "alreadyJoined" | "optedOut" | "full";
    } & CampaignNames)
  | ({ status: "closed"; campaignStatus: Exclude<CampaignStatus, "ACTIVE"> } & CampaignNames);

/**
 * Clic sur « Participer » sous l'annonce d'une campagne (#29). Mêmes règles que le lien
 * d'invitation (`acceptInvitation`, côté site) : le testeur est créé en `INVITED`, sans accord, et
 * seul le bouton « J'accepte de participer » du message privé d'accueil le fait participer.
 *
 * Seul ce clic crée un testeur : un membre du serveur qui ne clique pas n'existe pas pour le bot,
 * qui ne peut donc rien lui écrire.
 */
export async function participate(
  { prisma, jobs }: { prisma: PrismaClient; jobs: JobSender },
  { campaignId, discordUserId, displayName }: ParticipateRequest,
): Promise<ParticipateResult> {
  const campaign = await prisma.campaign.findUnique({
    where: { id: campaignId },
    select: { status: true, name: true, owner: { select: { name: true } } },
  });
  if (!campaign) return { status: "unknownCampaign" };
  const names: CampaignNames = { campaignName: campaign.name, ownerName: campaign.owner.name };
  if (campaign.status !== "ACTIVE") {
    return { status: "closed", campaignStatus: campaign.status, ...names };
  }

  const existing = await prisma.tester.findUnique({
    where: { campaignId_discordUserId: { campaignId, discordUserId } },
    select: { id: true, status: true },
  });
  if (existing?.status === "OPTED_OUT") return { status: "optedOut", ...names };
  if (existing?.status === "INVITED") {
    await enqueue(jobs, "send-welcome", { testerId: existing.id });
    return { status: "alreadyInvited", ...names };
  }
  if (existing) return { status: "alreadyJoined", ...names };

  const registered = await registerTester(prisma, {
    campaignId,
    channel: "DISCORD",
    discordUserId,
    displayName,
    source: "GUILD",
  });
  if (registered.status === "full") return { status: "full", ...names };
  // Double clic : l'autre clic a créé le testeur et placé l'accueil.
  if (registered.status === "exists") return { status: "alreadyInvited", ...names };

  // Si la tâche ne part pas, l'erreur remonte : un nouveau clic la replacera (`alreadyInvited`).
  await enqueue(jobs, "send-welcome", { testerId: registered.testerId });
  return { status: "joined", ...names };
}
