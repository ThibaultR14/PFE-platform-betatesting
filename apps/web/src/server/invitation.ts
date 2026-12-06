import "server-only";
import {
  canAdd,
  durationSummary,
  type CampaignStatus,
  type JoinSession,
  type Plan,
} from "@microbeta/core";
import { getPrisma, Prisma } from "@microbeta/db";
import { enqueue, type JobSender } from "@microbeta/jobs";
import { DiscordApiError, type DiscordApi } from "./discord-oauth";
import { testerCount } from "./quota";

/*
 * Lien d'invitation testeur (`/join/<inviteCode>`). Le testeur n'a pas de compte : il est identifié
 * par son compte Discord (session d'invitation chiffrée, voir `core/join-session.ts`).
 *
 * L'accord formel reste le bouton « J'accepte de participer » envoyé par le bot (docs/decisions.md) :
 * ici, le testeur est créé en `INVITED`, sans `consentAt`, et la tâche `send-welcome` est lancée.
 */

/** Ce que la page d'invitation montre de la campagne : rien de privé. */
export async function getInvitation(inviteCode: string) {
  const campaign = await getPrisma().campaign.findUnique({
    where: { inviteCode },
    select: {
      id: true,
      name: true,
      status: true,
      productDescription: true,
      productUrl: true,
      deadline: true,
      owner: { select: { name: true, plan: true } },
      microTests: {
        where: { archivedAt: null },
        select: { estimatedMinutes: true, archivedAt: true },
      },
    },
  });
  if (!campaign) return null;
  const { microTests, owner, ...rest } = campaign;
  return {
    ...rest,
    ownerName: owner.name,
    duration: durationSummary(microTests),
    full: !canAdd(owner.plan, "testersPerCampaign", await testerCount(campaign.id)),
  };
}

export type Invitation = NonNullable<Awaited<ReturnType<typeof getInvitation>>>;

/** Le testeur de ce compte Discord sur cette campagne, s'il existe déjà. */
export async function existingTester(campaignId: string, discordUserId: string) {
  return getPrisma().tester.findUnique({
    where: { campaignId_discordUserId: { campaignId, discordUserId } },
    select: { id: true, status: true },
  });
}

export type AcceptOutcome =
  | { status: "joined" }
  | { status: "alreadyJoined" }
  | { status: "optedOut" }
  | { status: "closed"; campaignStatus: CampaignStatus }
  | { status: "full" }
  | { status: "notFound" }
  | { status: "sessionMismatch" }
  | { status: "hubFailed" };

/**
 * Inscrit le testeur de la session à la campagne : ajout au serveur commun, `Tester` en `INVITED`
 * (unique par compte Discord et par campagne), puis `send-welcome`.
 *
 * - campagne pas `ACTIVE` (brouillon, en pause, terminée) : rien n'est créé ;
 * - déjà inscrit : rien n'est recréé (et l'accueil est relancé s'il est encore `INVITED`, la tâche
 *   étant sans doublon) ; désinscrit (`OPTED_OUT`) : pas de réinscription ;
 * - campagne complète (limite de testeurs de l'offre du porteur, désinscrits non comptés) : rien
 *   n'est créé. Vérifié avant l'ajout au serveur, puis revérifié à la création, campagne
 *   verrouillée : deux inscriptions simultanées ne dépassent pas la limite ;
 * - ajout au serveur impossible : rien n'est créé, le bot ne pourrait pas lui écrire.
 */
export async function acceptInvitation({
  inviteCode,
  session,
  discord,
  jobs,
}: {
  inviteCode: string;
  session: JoinSession;
  discord: DiscordApi;
  jobs: JobSender;
}): Promise<AcceptOutcome> {
  if (session.inviteCode !== inviteCode) return { status: "sessionMismatch" };
  const prisma = getPrisma();
  const campaign = await prisma.campaign.findUnique({
    where: { inviteCode },
    select: { id: true, status: true, owner: { select: { plan: true } } },
  });
  if (!campaign) return { status: "notFound" };
  if (campaign.status !== "ACTIVE") return { status: "closed", campaignStatus: campaign.status };

  const existing = await existingTester(campaign.id, session.discordUserId);
  if (existing?.status === "OPTED_OUT") return { status: "optedOut" };
  if (existing) {
    if (existing.status === "INVITED") {
      await enqueue(jobs, "send-welcome", { testerId: existing.id });
    }
    return { status: "alreadyJoined" };
  }
  const hasRoom = (plan: Plan, count: number) => canAdd(plan, "testersPerCampaign", count);
  if (!hasRoom(campaign.owner.plan, await testerCount(campaign.id))) return { status: "full" };

  try {
    await discord.addToHub(session.discordUserId, session.accessToken);
  } catch (error) {
    if (error instanceof DiscordApiError) {
      console.error(`[join] ajout au serveur commun impossible : ${error.message}`);
      return { status: "hubFailed" };
    }
    throw error;
  }

  let tester: { id: string } | null;
  try {
    tester = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaign.id} FOR UPDATE`;
      const { owner } = await tx.campaign.findUniqueOrThrow({
        where: { id: campaign.id },
        select: { owner: { select: { plan: true } } },
      });
      if (!hasRoom(owner.plan, await testerCount(campaign.id, tx))) return null;
      return tx.tester.create({
        data: {
          campaignId: campaign.id,
          discordUserId: session.discordUserId,
          displayName: session.displayName,
          source: "INVITE_LINK",
          status: "INVITED",
        },
        select: { id: true },
      });
    });
  } catch (error) {
    // Double clic : l'autre requête a créé le testeur entre-temps (contrainte unique).
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { status: "alreadyJoined" };
    }
    throw error;
  }
  if (!tester) return { status: "full" };

  await enqueue(jobs, "send-welcome", { testerId: tester.id });
  return { status: "joined" };
}
