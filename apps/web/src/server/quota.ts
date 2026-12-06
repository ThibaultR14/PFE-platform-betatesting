import "server-only";
import {
  QUOTA_CAMPAIGN_STATUSES,
  UNCOUNTED_TESTER_STATUS,
  canAdd,
  countOperations,
  monthStart,
  nextMonthStart,
  quotaStatus,
  type Plan,
  type QuotaStatus,
} from "@microbeta/core";
import { getPrisma, type Prisma } from "@microbeta/db";

/*
 * Ce que le porteur a consommé, pour les quotas de son offre (`core/quota.ts`). Chaque compteur
 * accepte un client de transaction : les vérifications qui protègent une écriture se font dans la
 * même transaction, la ligne verrouillée.
 */

type Db = Prisma.TransactionClient | ReturnType<typeof getPrisma>;

/** Campagnes lancées (actives ou en pause) du porteur. */
export async function activeCampaignCount(ownerId: string, db: Db = getPrisma()) {
  return db.campaign.count({
    where: { ownerId, status: { in: [...QUOTA_CAMPAIGN_STATUSES] } },
  });
}

/** Testeurs de la campagne qui comptent dans la limite (pas les désinscrits). */
export async function testerCount(campaignId: string, db: Db = getPrisma()) {
  return db.tester.count({
    where: { campaignId, status: { not: UNCOUNTED_TESTER_STATUS } },
  });
}

/** Opérations IA (générations et découpages) du porteur depuis le début du mois, à Paris. */
export async function aiOperationsThisMonth(
  ownerId: string,
  now: Date = new Date(),
  db: Db = getPrisma(),
) {
  const rows = await db.aiUsage.findMany({
    where: { userId: ownerId, createdAt: { gte: monthStart(now) } },
    select: { operationId: true },
  });
  return countOperations(rows);
}

/** Les quotas du porteur valables pour tout le compte, et quand repart le quota IA. */
export async function ownerQuotas(
  owner: { id: string; plan: Plan },
  now: Date = new Date(),
): Promise<{ activeCampaigns: QuotaStatus; aiGenerations: QuotaStatus; aiResetsAt: Date }> {
  const [campaigns, operations] = await Promise.all([
    activeCampaignCount(owner.id),
    aiOperationsThisMonth(owner.id, now),
  ]);
  return {
    activeCampaigns: quotaStatus(owner.plan, "activeCampaigns", campaigns),
    aiGenerations: quotaStatus(owner.plan, "aiGenerationsPerMonth", operations),
    aiResetsAt: nextMonthStart(now),
  };
}

/** L'offre actuelle du porteur, relue en base (elle peut changer par le webhook Stripe). */
export async function ownerPlan(ownerId: string, db: Db = getPrisma()): Promise<Plan> {
  const owner = await db.user.findUniqueOrThrow({ where: { id: ownerId }, select: { plan: true } });
  return owner.plan;
}

/**
 * Le porteur peut-il lancer une opération IA de plus ce mois-ci ? Vérifié avant l'appel, sans
 * verrou (l'appel dure jusqu'à une minute) : deux clics simultanés sur deux campagnes peuvent
 * dépasser d'une opération, ce qui est accepté.
 */
export async function canStartAiOperation(ownerId: string, now: Date = new Date()) {
  const [plan, used] = await Promise.all([ownerPlan(ownerId), aiOperationsThisMonth(ownerId, now)]);
  return canAdd(plan, "aiGenerationsPerMonth", used);
}
