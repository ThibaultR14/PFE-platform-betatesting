import { completionRate, progressMatrix } from "@microbeta/core";
import { getPrisma } from "@microbeta/db";

/*
 * Progression des testeurs d'une campagne, pour le tableau de bord du porteur. Ne renvoie rien
 * d'une campagne d'un autre porteur.
 */

export async function getCampaignProgress(ownerId: string, campaignId: string, now = new Date()) {
  const campaign = await getPrisma().campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: {
      reminder1Hours: true,
      microTests: {
        where: { archivedAt: null },
        select: { id: true, position: true, title: true, archivedAt: true },
      },
      testers: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: {
          id: true,
          displayName: true,
          status: true,
          assignments: { select: { microTestId: true, status: true, sentAt: true } },
        },
      },
    },
  });
  if (!campaign) return null;

  const rows = progressMatrix(campaign.testers, campaign.microTests, campaign.reminder1Hours, now);
  const microTests = [...campaign.microTests].sort(
    (a, b) => a.position - b.position || a.id.localeCompare(b.id),
  );
  const testerCounts = campaign.testers.reduce<Partial<Record<string, number>>>((counts, t) => {
    counts[t.status] = (counts[t.status] ?? 0) + 1;
    return counts;
  }, {});
  return {
    microTests: microTests.map(({ id, title }) => ({ id, title })),
    rows: rows.map(({ tester, cells, completed, late }) => ({
      id: tester.id,
      displayName: tester.displayName,
      status: tester.status,
      cells,
      completed,
      late,
    })),
    completion: completionRate(campaign.testers, campaign.microTests),
    testerCounts,
    lateCount: rows.filter((r) => r.late).length,
  };
}

export type CampaignProgress = NonNullable<Awaited<ReturnType<typeof getCampaignProgress>>>;
