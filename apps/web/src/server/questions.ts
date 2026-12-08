import {
  activeInOrder,
  nextQuestionVersion,
  questionOptions,
  questionUpdateError,
  removalMode,
  reorderedPositions,
  type QuestionInput,
} from "@microbeta/core";
import { getPrisma, Prisma } from "@microbeta/db";
import { RESOURCE_ORDER, RESOURCE_SELECT } from "./resources";

/*
 * Questions d'un micro-test, côté porteur. Chaque fonction prend l'id du porteur connecté et
 * ne touche qu'aux questions des micro-tests actifs (non archivés) de ses campagnes.
 */

type Tx = Prisma.TransactionClient;

/** `options` en BDD : la liste des choix, ou NULL pour les types sans choix. */
const optionsData = (options: string[] | null) => options ?? Prisma.DbNull;

/** Le micro-test actif s'il appartient au porteur, avec « déjà envoyé à quelqu'un ». */
async function ownedMicroTest(tx: Tx, ownerId: string, microTestId: string) {
  const microTest = await tx.microTest.findFirst({
    where: { id: microTestId, archivedAt: null, campaign: { ownerId } },
    select: { id: true, _count: { select: { assignments: { where: { sentAt: { not: null } } } } } },
  });
  return microTest ? { id: microTest.id, posed: microTest._count.assignments > 0 } : null;
}

/** Le micro-test et ses questions (actives dans l'ordre, puis archivées). `null` si introuvable. */
export async function getOwnerMicroTest(ownerId: string, campaignId: string, microTestId: string) {
  const microTest = await getPrisma().microTest.findFirst({
    where: { id: microTestId, campaignId, archivedAt: null, campaign: { ownerId } },
    select: {
      id: true,
      title: true,
      instructions: true,
      estimatedMinutes: true,
      _count: { select: { assignments: { where: { sentAt: { not: null } } } } },
      questions: {
        select: {
          id: true,
          position: true,
          type: true,
          prompt: true,
          options: true,
          required: true,
          version: true,
          archivedAt: true,
          _count: { select: { answers: true } },
        },
      },
      resources: { select: RESOURCE_SELECT, orderBy: RESOURCE_ORDER },
    },
  });
  if (!microTest) return null;

  const { _count, questions: rows, resources, ...rest } = microTest;
  const questions = rows.map(({ _count: counts, options, ...q }) => ({
    ...q,
    options: q.type === "SINGLE" || q.type === "MULTI" ? questionOptions(options) : null,
    answerCount: counts.answers,
  }));
  return {
    microTest: { ...rest, sentCount: _count.assignments },
    active: activeInOrder(questions),
    archived: questions.filter((q) => q.archivedAt !== null),
    resources,
  };
}

export type EditorQuestion = NonNullable<
  Awaited<ReturnType<typeof getOwnerMicroTest>>
>["active"][number];

/** Ajoute une question à la fin du micro-test. `null` si le micro-test est introuvable. */
export async function addQuestion(ownerId: string, microTestId: string, input: QuestionInput) {
  return getPrisma().$transaction(async (tx) => {
    if (!(await ownedMicroTest(tx, ownerId, microTestId))) return null;
    const last = await tx.question.aggregate({ where: { microTestId }, _max: { position: true } });
    return tx.question.create({
      data: {
        microTestId,
        position: (last._max.position ?? -1) + 1,
        type: input.type,
        prompt: input.prompt,
        options: optionsData(input.options),
        required: input.required,
      },
      select: { id: true },
    });
  });
}

/** La question active du porteur (verrouillée jusqu'à la fin de la transaction), ou `null`. */
async function lockOwnedQuestion(tx: Tx, ownerId: string, questionId: string) {
  const question = await tx.question.findFirst({
    where: {
      id: questionId,
      archivedAt: null,
      microTest: { archivedAt: null, campaign: { ownerId } },
    },
    select: { id: true, microTestId: true },
  });
  if (!question) return null;
  // Une réponse en cours d'enregistrement (bot ou page web) est attendue, puis comptée.
  await tx.$queryRaw`SELECT id FROM "Question" WHERE id = ${questionId} FOR UPDATE`;
  return tx.question.findUniqueOrThrow({
    where: { id: questionId },
    select: {
      type: true,
      prompt: true,
      options: true,
      required: true,
      version: true,
      microTestId: true,
      _count: { select: { answers: true } },
    },
  });
}

/**
 * Modifie une question. La version augmente si le micro-test a déjà été envoyé ; le type ne
 * change plus dès qu'il y a des réponses.
 */
export async function updateQuestion(
  ownerId: string,
  questionId: string,
  input: QuestionInput,
): Promise<"saved" | "notFound" | "typeLocked"> {
  return getPrisma().$transaction(async (tx) => {
    const current = await lockOwnedQuestion(tx, ownerId, questionId);
    if (!current) return "notFound";
    if (questionUpdateError(current, input, current._count.answers)) return "typeLocked";
    const microTest = await ownedMicroTest(tx, ownerId, current.microTestId);
    await tx.question.update({
      where: { id: questionId },
      data: {
        type: input.type,
        prompt: input.prompt,
        options: optionsData(input.options),
        required: input.required,
        version: nextQuestionVersion(current, input, microTest?.posed ?? true),
      },
    });
    return "saved";
  });
}

/** Archive la question si elle a des réponses, l'efface sinon. `null` si introuvable. */
export async function removeQuestion(ownerId: string, questionId: string) {
  return getPrisma().$transaction(async (tx) => {
    const current = await lockOwnedQuestion(tx, ownerId, questionId);
    if (!current) return null;
    const mode = removalMode(current._count.answers);
    if (mode === "archive") {
      await tx.question.update({ where: { id: questionId }, data: { archivedAt: new Date() } });
    } else {
      await tx.question.delete({ where: { id: questionId } });
    }
    return mode;
  });
}

/** Range les questions actives dans l'ordre donné. `false` si la liste n'est plus à jour. */
export async function reorderQuestions(ownerId: string, microTestId: string, orderedIds: string[]) {
  return getPrisma().$transaction(async (tx) => {
    if (!(await ownedMicroTest(tx, ownerId, microTestId))) return false;
    const active = await tx.question.findMany({
      where: { microTestId, archivedAt: null },
      select: { id: true },
    });
    const positions = reorderedPositions(
      active.map((q) => q.id),
      orderedIds,
    );
    if (!positions) return false;
    for (const { id, position } of positions) {
      await tx.question.update({ where: { id }, data: { position } });
    }
    return true;
  });
}
