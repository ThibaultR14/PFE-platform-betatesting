import {
  activeInOrder,
  removalMode,
  reorderedPositions,
  type MicroTestDraft,
  type MicroTestInput,
} from "@microbeta/core";
import { getPrisma, Prisma } from "@microbeta/db";

/*
 * Corpus d'une campagne (micro-tests), côté porteur. Chaque fonction prend l'id du porteur
 * connecté et ne touche qu'aux micro-tests de ses campagnes : sinon elle renvoie `null` / `false`.
 */

/** Le corpus de la campagne : micro-tests actifs dans l'ordre, puis archivés. */
export async function getOwnerCorpus(ownerId: string, campaignId: string) {
  const campaign = await getPrisma().campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: {
      id: true,
      microTests: {
        select: {
          id: true,
          position: true,
          title: true,
          instructions: true,
          estimatedMinutes: true,
          archivedAt: true,
          // Questions actives, pour les montrer sous chaque micro-test sans changer de page.
          questions: {
            where: { archivedAt: null },
            orderBy: { position: "asc" },
            select: { id: true, type: true, prompt: true },
          },
          assignments: { select: { sentAt: true } },
          _count: { select: { resources: true } },
        },
      },
    },
  });
  if (!campaign) return null;

  const microTests = campaign.microTests.map(({ assignments, _count, ...mt }) => ({
    ...mt,
    questionCount: mt.questions.length,
    /** Documents joints (#83). */
    resourceCount: _count.resources,
    /** Testeurs à qui il est attribué (envoyé ou planifié) : s'il y en a, il sera archivé. */
    assignmentCount: assignments.length,
    /** Testeurs qui l'ont déjà reçu. */
    sentCount: assignments.filter((a) => a.sentAt !== null).length,
  }));
  return {
    active: activeInOrder(microTests),
    archived: microTests
      .filter((mt) => mt.archivedAt !== null)
      .sort((a, b) => (b.archivedAt?.getTime() ?? 0) - (a.archivedAt?.getTime() ?? 0)),
  };
}

export type CorpusMicroTest = NonNullable<
  Awaited<ReturnType<typeof getOwnerCorpus>>
>["active"][number];

/**
 * Crée un micro-test et toutes ses questions (page de création, #82), à la fin du corpus, dans
 * une seule transaction. `null` si la campagne n'est pas au porteur.
 */
export async function createMicroTestWithQuestions(
  ownerId: string,
  campaignId: string,
  draft: MicroTestDraft,
) {
  return getPrisma().$transaction(async (tx) => {
    const campaign = await tx.campaign.findFirst({
      where: { id: campaignId, ownerId },
      select: { id: true },
    });
    if (!campaign) return null;
    const last = await tx.microTest.aggregate({ where: { campaignId }, _max: { position: true } });
    return tx.microTest.create({
      data: {
        ...draft.microTest,
        campaignId,
        position: (last._max.position ?? -1) + 1,
        questions: {
          create: draft.questions.map((q, position) => ({
            position,
            type: q.type,
            prompt: q.prompt,
            options: q.options ?? Prisma.DbNull,
            required: q.required,
          })),
        },
      },
      select: { id: true },
    });
  });
}

/** Ajoute un micro-test à la fin du corpus. `null` si la campagne n'est pas au porteur. */
export async function addMicroTest(ownerId: string, campaignId: string, input: MicroTestInput) {
  const prisma = getPrisma();
  return prisma.$transaction(async (tx) => {
    const campaign = await tx.campaign.findFirst({
      where: { id: campaignId, ownerId },
      select: { id: true },
    });
    if (!campaign) return null;
    const last = await tx.microTest.aggregate({ where: { campaignId }, _max: { position: true } });
    return tx.microTest.create({
      data: { ...input, campaignId, position: (last._max.position ?? -1) + 1 },
      select: { id: true, position: true },
    });
  });
}

/** Modifie titre, consignes et durée. `false` si le micro-test n'est pas au porteur ou est archivé. */
export async function updateMicroTest(ownerId: string, microTestId: string, input: MicroTestInput) {
  const { count } = await getPrisma().microTest.updateMany({
    where: { id: microTestId, archivedAt: null, campaign: { ownerId } },
    data: input,
  });
  return count === 1;
}

/**
 * Supprime un micro-test : archivé s'il a au moins un assignment (envoyé ou planifié), effacé sinon
 * (avec ses questions). `null` si le micro-test n'est pas au porteur ou déjà archivé.
 *
 * La ligne du micro-test est verrouillée avant le comptage : un assignment que le bot est en train
 * de créer est attendu puis compté, et le micro-test est archivé au lieu d'être effacé.
 */
export async function removeMicroTest(ownerId: string, microTestId: string) {
  return getPrisma().$transaction(async (tx) => {
    const owned = await tx.microTest.findFirst({
      where: { id: microTestId, archivedAt: null, campaign: { ownerId } },
      select: { id: true },
    });
    if (!owned) return null;

    await tx.$queryRaw`SELECT id FROM "MicroTest" WHERE id = ${microTestId} FOR UPDATE`;
    const assignments = await tx.assignment.count({ where: { microTestId } });
    const mode = removalMode(assignments);
    if (mode === "archive") {
      await tx.microTest.update({ where: { id: microTestId }, data: { archivedAt: new Date() } });
    } else {
      await tx.microTest.delete({ where: { id: microTestId } });
    }
    return mode;
  });
}

/**
 * Range les micro-tests actifs dans l'ordre donné (positions 0, 1, 2…).
 * `false` si la campagne n'est pas au porteur, ou si la liste ne correspond plus au corpus actuel.
 */
export async function reorderMicroTests(ownerId: string, campaignId: string, orderedIds: string[]) {
  return getPrisma().$transaction(async (tx) => {
    const campaign = await tx.campaign.findFirst({
      where: { id: campaignId, ownerId },
      select: { id: true },
    });
    if (!campaign) return false;
    const active = await tx.microTest.findMany({
      where: { campaignId, archivedAt: null },
      select: { id: true },
    });
    const positions = reorderedPositions(
      active.map((mt) => mt.id),
      orderedIds,
    );
    if (!positions) return false;
    for (const { id, position } of positions) {
      await tx.microTest.update({ where: { id }, data: { position } });
    }
    return true;
  });
}
