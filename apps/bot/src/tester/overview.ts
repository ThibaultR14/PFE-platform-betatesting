import type { JourneyAssignment } from "@microbeta/core";
import type { CampaignStatus, PrismaClient, TesterStatus } from "@microbeta/db";

/** Une campagne à laquelle un compte Discord participe (choix d'une campagne dans les commandes). */
export interface OngoingCampaign {
  testerId: string;
  status: TesterStatus;
  campaignName: string;
  ownerName: string;
}

/** Limite Discord du nombre de choix d'un menu de sélection. */
export const ONGOING_MAX = 25;

/** Campagnes que les commandes proposent : le porteur peut encore y envoyer quelque chose. */
const ONGOING_CAMPAIGN_STATUSES: CampaignStatus[] = ["ACTIVE", "PAUSED"];

/**
 * Campagnes en cours d'un compte Discord, les plus récentes d'abord : accord donné, pas
 * désinscrit, campagne lancée (ou en pause) et pas terminée. 25 au plus.
 */
export async function ongoingCampaigns(
  prisma: PrismaClient,
  discordUserId: string,
): Promise<OngoingCampaign[]> {
  const testers = await prisma.tester.findMany({
    where: {
      discordUserId,
      consentAt: { not: null },
      status: { not: "OPTED_OUT" },
      campaign: { status: { in: ONGOING_CAMPAIGN_STATUSES } },
    },
    select: {
      id: true,
      status: true,
      campaign: { select: { name: true, owner: { select: { name: true } } } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: ONGOING_MAX,
  });
  return testers.map((tester) => ({
    testerId: tester.id,
    status: tester.status,
    campaignName: tester.campaign.name,
    ownerName: tester.campaign.owner.name,
  }));
}

/** Micro-test tel que les boutons d'information en parlent. */
export interface OverviewMicroTest {
  id: string;
  position: number;
  archivedAt: Date | null;
  title: string;
  estimatedMinutes: number;
  /** Nombre de questions actives. */
  questionCount: number;
}

/** Tout ce que les boutons ℹ️ ⏰ 📊 et 🛑 affichent d'un testeur et de sa campagne. */
export interface TesterOverview {
  testerId: string;
  /** `null` pour un testeur par email (#107) : ces boutons ne sont pas les siens. */
  discordUserId: string | null;
  status: TesterStatus;
  campaign: {
    name: string;
    status: CampaignStatus;
    productDescription: string;
    productUrl: string | null;
    deadline: Date | null;
    cadenceHours: number;
    ownerName: string;
  };
  microTests: OverviewMicroTest[];
  assignments: JourneyAssignment[];
}

/** Lit un testeur, sa campagne, ses micro-tests et ses assignments. `null` s'il n'existe plus. */
export async function loadTesterOverview(
  prisma: PrismaClient,
  testerId: string,
): Promise<TesterOverview | null> {
  const tester = await prisma.tester.findUnique({
    where: { id: testerId },
    select: {
      id: true,
      discordUserId: true,
      status: true,
      assignments: {
        select: { microTestId: true, status: true, scheduledAt: true, currentQuestionIdx: true },
      },
      campaign: {
        select: {
          name: true,
          status: true,
          productDescription: true,
          productUrl: true,
          deadline: true,
          cadenceHours: true,
          owner: { select: { name: true } },
          microTests: {
            select: {
              id: true,
              position: true,
              archivedAt: true,
              title: true,
              estimatedMinutes: true,
              _count: { select: { questions: { where: { archivedAt: null } } } },
            },
          },
        },
      },
    },
  });
  if (!tester) return null;

  const { campaign } = tester;
  return {
    testerId: tester.id,
    discordUserId: tester.discordUserId,
    status: tester.status,
    campaign: {
      name: campaign.name,
      status: campaign.status,
      productDescription: campaign.productDescription,
      productUrl: campaign.productUrl,
      deadline: campaign.deadline,
      cadenceHours: campaign.cadenceHours,
      ownerName: campaign.owner.name,
    },
    microTests: campaign.microTests.map(({ _count, ...mt }) => ({
      ...mt,
      questionCount: _count.questions,
    })),
    assignments: tester.assignments,
  };
}
