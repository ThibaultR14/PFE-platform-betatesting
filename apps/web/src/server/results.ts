import { activeInOrder, resultsByVersion } from "@microbeta/core";
import { getPrisma } from "@microbeta/db";

/*
 * Réponses d'une campagne regroupées par micro-test, question et version (onglet Réponses).
 * Ne renvoie rien d'une campagne d'un autre porteur.
 */

/** Actifs dans l'ordre, puis archivés qui ont encore des réponses à montrer. */
function visible<T extends { id: string; position: number; archivedAt: Date | null }>(
  items: readonly T[],
  hasAnswers: (item: T) => boolean,
) {
  return [
    ...activeInOrder(items),
    ...items
      .filter((item) => item.archivedAt !== null && hasAnswers(item))
      .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id)),
  ];
}

export async function getCampaignResults(ownerId: string, campaignId: string) {
  const campaign = await getPrisma().campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: {
      microTests: {
        select: {
          id: true,
          position: true,
          title: true,
          archivedAt: true,
          questions: {
            select: {
              id: true,
              position: true,
              type: true,
              prompt: true,
              version: true,
              archivedAt: true,
              answers: { select: { value: true, questionSnapshot: true, createdAt: true } },
            },
          },
        },
      },
    },
  });
  if (!campaign) return null;

  const microTests = visible(campaign.microTests, (mt) =>
    mt.questions.some((q) => q.answers.length > 0),
  ).map((mt) => ({
    id: mt.id,
    title: mt.title,
    archived: mt.archivedAt !== null,
    questions: visible(mt.questions, (q) => q.answers.length > 0).map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      version: q.version,
      archived: q.archivedAt !== null,
      versions: resultsByVersion(q.answers),
    })),
  }));
  return {
    microTests,
    answerCount: campaign.microTests.reduce(
      (sum, mt) => sum + mt.questions.reduce((s, q) => s + q.answers.length, 0),
      0,
    ),
  };
}

export type CampaignResults = NonNullable<Awaited<ReturnType<typeof getCampaignResults>>>;
export type ResultQuestion = CampaignResults["microTests"][number]["questions"][number];
