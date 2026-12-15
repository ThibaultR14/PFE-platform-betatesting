import "server-only";
import type { TesterIdentifier } from "@microbeta/core";
import { getPrisma, type Prisma, type TesterStatus } from "@microbeta/db";

/*
 * Suppression RGPD des données d'un testeur (W17). On efface la ligne `Tester` : ses assignments,
 * réponses, questions au porteur et journal d'envois partent avec (`onDelete: Cascade`).
 * Le tableau de bord, les résultats et l'export sont calculés à la volée : ils suivent.
 * Les tâches pg-boss déjà en file relisent la BDD et ne font rien pour un testeur disparu.
 */

export type TesterDeletionOutcome = "deleted" | "notFound";

/** Côté porteur : seulement un testeur d'une de ses campagnes. */
export async function deleteOwnerTester(
  ownerId: string,
  testerId: string,
): Promise<TesterDeletionOutcome> {
  const { count } = await getPrisma().tester.deleteMany({
    where: { id: testerId, campaign: { ownerId } },
  });
  return count > 0 ? "deleted" : "notFound";
}

export interface TesterRecord {
  id: string;
  displayName: string;
  status: TesterStatus;
  createdAt: Date;
  campaignName: string;
  ownerName: string;
  answers: number;
}

/**
 * Les testeurs que désigne un id Discord ou un email. Par email (casse ignorée), on trouve ceux qui
 * participent par ce canal (#107) et ceux de Discord qui l'ont donné comme email de secours.
 *
 * `mode: "insensitive"` devient un `ILIKE`, où `_` et `%` sont des jokers : sans les échapper,
 * chercher `jean_paul@…` trouverait, et supprimerait, aussi `jeanxpaul@…`.
 */
function matching(identifier: TesterIdentifier): Prisma.TesterWhereInput {
  if (identifier.kind === "discord") return { discordUserId: identifier.discordUserId };
  const pattern = identifier.email.replace(/[\\%_]/g, "\\$&");
  return { email: { equals: pattern, mode: "insensitive" } };
}

/** Côté admin : toutes les participations d'un testeur, toutes campagnes confondues. */
export async function findTesterRecords(identifier: TesterIdentifier): Promise<TesterRecord[]> {
  const testers = await getPrisma().tester.findMany({
    where: matching(identifier),
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      displayName: true,
      status: true,
      createdAt: true,
      campaign: { select: { name: true, owner: { select: { name: true } } } },
      assignments: { select: { _count: { select: { answers: true } } } },
    },
  });
  return testers.map(({ campaign, assignments, ...tester }) => ({
    ...tester,
    campaignName: campaign.name,
    ownerName: campaign.owner.name,
    answers: assignments.reduce((sum, a) => sum + a._count.answers, 0),
  }));
}

/** Côté admin : supprime toutes les participations d'un testeur. Renvoie leur nombre. */
export async function deleteTesterRecords(identifier: TesterIdentifier): Promise<number> {
  const { count } = await getPrisma().tester.deleteMany({ where: matching(identifier) });
  return count;
}
