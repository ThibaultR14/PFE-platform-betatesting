import "server-only";
import { isAdminDiscordId, monthStart, parseAdminDiscordIds } from "@microbeta/core";
import { getPrisma, Prisma, type Plan } from "@microbeta/db";

/*
 * Page admin (`/admin`) : coûts IA et envois échoués. Réservée aux comptes Discord de la liste
 * blanche `ADMIN_DISCORD_IDS`, relue en BDD à chaque rendu.
 */

type AdminEnv = Readonly<Record<string, string | undefined>>;

export function adminDiscordIds(env: AdminEnv = process.env) {
  return parseAdminDiscordIds(env.ADMIN_DISCORD_IDS);
}

/** Le porteur `ownerId` est-il admin ? */
export async function isAdmin(ownerId: string, env: AdminEnv = process.env) {
  const admins = adminDiscordIds(env);
  if (admins.size === 0) return false;
  const user = await getPrisma().user.findUnique({
    where: { id: ownerId },
    select: { discordId: true },
  });
  return isAdminDiscordId(user?.discordId, admins);
}

export interface AiCostRow {
  /** `AAAA-MM`, à l'heure de Paris. */
  month: string;
  ownerId: string;
  ownerName: string;
  plan: Plan;
  operations: number;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: Prisma.Decimal;
}

export interface AiCostMonth {
  month: string;
  operations: number;
  calls: number;
  costUsd: Prisma.Decimal;
  /** Les porteurs du mois, du plus coûteux au moins coûteux. */
  owners: AiCostRow[];
}

/**
 * Coût IA par mois (le plus récent d'abord), puis par porteur. Agrégé en SQL : `AiUsage` n'est
 * jamais chargé ligne par ligne. Une opération = un `operationId` (une ligne sans id compte pour
 * une), comme le quota.
 */
export async function aiCostsByMonth(): Promise<AiCostMonth[]> {
  const rows = await getPrisma().$queryRaw<
    {
      month: string;
      ownerId: string;
      ownerName: string;
      plan: Plan;
      operations: number;
      calls: number;
      inputTokens: bigint;
      outputTokens: bigint;
      costUsd: Prisma.Decimal;
    }[]
  >`
    SELECT
      to_char(a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Paris', 'YYYY-MM') AS month,
      u.id AS "ownerId",
      u.name AS "ownerName",
      u.plan::text AS plan,
      COUNT(DISTINCT COALESCE(a."operationId", a.id))::int AS operations,
      COUNT(*)::int AS calls,
      SUM(a."inputTokens")::bigint AS "inputTokens",
      SUM(a."outputTokens")::bigint AS "outputTokens",
      SUM(a."costUsd") AS "costUsd"
    FROM "AiUsage" a
    JOIN "User" u ON u.id = a."userId"
    GROUP BY 1, u.id, u.name, u.plan
    ORDER BY 1 DESC, SUM(a."costUsd") DESC, u.name ASC
  `;

  const months = new Map<string, AiCostMonth>();
  for (const row of rows) {
    const owner: AiCostRow = {
      ...row,
      inputTokens: Number(row.inputTokens),
      outputTokens: Number(row.outputTokens),
      costUsd: new Prisma.Decimal(row.costUsd),
    };
    const month = months.get(row.month) ?? {
      month: row.month,
      operations: 0,
      calls: 0,
      costUsd: new Prisma.Decimal(0),
      owners: [],
    };
    month.operations += owner.operations;
    month.calls += owner.calls;
    month.costUsd = month.costUsd.plus(owner.costUsd);
    month.owners.push(owner);
    months.set(row.month, month);
  }
  return [...months.values()];
}

const FAILED_RECENT_DAYS = 7;

/** Chiffres de l'en-tête : coût total et du mois, envois échoués. */
export async function adminTotals(now: Date = new Date()) {
  const prisma = getPrisma();
  const since = new Date(now.getTime() - FAILED_RECENT_DAYS * 24 * 60 * 60 * 1000);
  const [all, month, failed, failedRecent] = await Promise.all([
    prisma.aiUsage.aggregate({ _sum: { costUsd: true }, _count: true }),
    prisma.aiUsage.aggregate({
      where: { createdAt: { gte: monthStart(now) } },
      _sum: { costUsd: true },
      _count: true,
    }),
    prisma.outboundMessage.count({ where: { status: "FAILED" } }),
    prisma.outboundMessage.count({ where: { status: "FAILED", createdAt: { gte: since } } }),
  ]);
  return {
    costUsd: all._sum.costUsd ?? new Prisma.Decimal(0),
    calls: all._count,
    monthCostUsd: month._sum.costUsd ?? new Prisma.Decimal(0),
    monthCalls: month._count,
    failedSends: failed,
    failedSendsRecent: failedRecent,
    failedRecentDays: FAILED_RECENT_DAYS,
  };
}

/** Les derniers envois échoués, sans donnée personnelle du testeur. */
export async function recentFailedSends(limit = 20) {
  const rows = await getPrisma().outboundMessage.findMany({
    where: { status: "FAILED" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    select: {
      id: true,
      kind: true,
      error: true,
      createdAt: true,
      tester: {
        select: {
          campaign: { select: { id: true, name: true, owner: { select: { name: true } } } },
        },
      },
    },
  });
  return rows.map(({ tester, ...row }) => ({
    ...row,
    campaignName: tester.campaign.name,
    ownerName: tester.campaign.owner.name,
  }));
}
