import "server-only";
import {
  AiGenerationError,
  generationConfig,
  splitIntoMicroTests,
  type AiGenerationErrorCode,
  type AiProvider,
  type SplitProposal,
} from "@microbeta/ai";
import {
  activeInOrder,
  canSplit,
  checkSplit,
  parseSplitGroups,
  questionOptions,
  type MicroTestInput,
  type QuestionKind,
} from "@microbeta/core";
import { getPrisma, type Prisma } from "@microbeta/db";
import { randomUUID } from "node:crypto";
import { recordAiUsage } from "./ai-usage";
import { canStartAiOperation } from "./quota";

/*
 * Découpage du corpus en micro-tests par l'IA (W6), en deux temps :
 * 1. `proposeSplit` appelle l'IA et renvoie l'avant / après, sans rien enregistrer ;
 * 2. `applySplit` revérifie la proposition (elle revient du navigateur) et l'enregistre.
 *
 * Seuls les micro-tests actifs sans aucun assignment (jamais planifiés ni envoyés) sont découpés :
 * ceux déjà attribués à un testeur restent tels quels.
 */

type Db = Prisma.TransactionClient | ReturnType<typeof getPrisma>;

export interface SplitQuestionView {
  id: string;
  type: QuestionKind;
  prompt: string;
}

export interface SplitBefore {
  id: string;
  title: string;
  questions: SplitQuestionView[];
}

export interface SplitAfter extends MicroTestInput {
  questions: SplitQuestionView[];
}

export type ProposeOutcome =
  | { status: "proposed"; before: SplitBefore[]; after: SplitAfter[]; kept: number }
  | { status: "notFound" }
  | { status: "tooFewQuestions"; count: number }
  | { status: "quotaReached" }
  | { status: "failed"; code: AiGenerationErrorCode };

export type ApplyOutcome =
  | { status: "applied"; microTestCount: number }
  | { status: "notFound" }
  | { status: "invalid" }
  | { status: "changed" };

/**
 * Micro-tests actifs de la campagne, dans l'ordre, partagés entre découpables (aucun assignment)
 * et conservés. Les questions sont les questions actives, dans l'ordre.
 */
async function splittableCorpus(db: Db, campaignId: string) {
  const rows = await db.microTest.findMany({
    where: { campaignId, archivedAt: null },
    select: {
      id: true,
      position: true,
      title: true,
      archivedAt: true,
      _count: { select: { assignments: true } },
      questions: {
        where: { archivedAt: null },
        select: {
          id: true,
          position: true,
          type: true,
          prompt: true,
          options: true,
          archivedAt: true,
        },
      },
    },
  });
  const active = activeInOrder(rows);
  const splittable = active
    .filter((mt) => mt._count.assignments === 0)
    .map((mt) => ({ id: mt.id, title: mt.title, questions: activeInOrder(mt.questions) }));
  return { splittable, kept: active.length - splittable.length };
}

/** Le porteur ne voit que ses campagnes. */
async function ownedCampaign(db: Db, ownerId: string, campaignId: string) {
  return db.campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: { id: true, name: true, productDescription: true, productUrl: true },
  });
}

/** Ce qu'on peut découper : affiché avant de lancer l'IA (bouton actif ou non). */
export async function splitSummary(ownerId: string, campaignId: string) {
  const prisma = getPrisma();
  if (!(await ownedCampaign(prisma, ownerId, campaignId))) return null;
  const { splittable, kept } = await splittableCorpus(prisma, campaignId);
  const questionCount = splittable.reduce((sum, mt) => sum + mt.questions.length, 0);
  return {
    questionCount,
    microTestCount: splittable.length,
    kept,
    possible: canSplit(questionCount),
  };
}

/**
 * Demande à l'IA un découpage des questions des micro-tests découpables. Rien n'est enregistré,
 * sauf l'usage IA (`AiUsage`, `kind = SPLIT`), à chaque appel facturé. Refusé
 * (`quotaReached`) si le porteur a épuisé ses opérations IA du mois.
 */
export async function proposeSplit(
  ownerId: string,
  campaignId: string,
  config: { provider: AiProvider; model: string } = generationConfig(),
): Promise<ProposeOutcome> {
  const prisma = getPrisma();
  const campaign = await ownedCampaign(prisma, ownerId, campaignId);
  if (!campaign) return { status: "notFound" };

  const { splittable, kept } = await splittableCorpus(prisma, campaignId);
  const questions = splittable.flatMap((mt) =>
    mt.questions.map((q) => ({
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      options: q.type === "SINGLE" || q.type === "MULTI" ? questionOptions(q.options) : null,
      currentMicroTest: mt.title,
    })),
  );
  if (!canSplit(questions.length)) return { status: "tooFewQuestions", count: questions.length };
  if (!(await canStartAiOperation(ownerId))) return { status: "quotaReached" };

  const operation = { ownerId, campaignId, kind: "SPLIT" as const, operationId: randomUUID() };
  let proposal: SplitProposal;
  try {
    proposal = await splitIntoMicroTests({
      provider: config.provider,
      model: config.model,
      product: {
        name: campaign.name,
        description: campaign.productDescription,
        url: campaign.productUrl,
      },
      questions,
      onUsage: (usage) => recordAiUsage(operation, usage),
    });
  } catch (error) {
    if (error instanceof AiGenerationError) {
      console.error(`[ai] découpage du corpus ${campaignId} : ${error.code}`, error.message);
      return { status: "failed", code: error.code };
    }
    throw error;
  }

  const view = new Map(
    questions.map((q) => [q.id, { id: q.id, type: q.type, prompt: q.prompt }] as const),
  );
  return {
    status: "proposed",
    kept,
    before: splittable.map((mt) => ({
      id: mt.id,
      title: mt.title,
      questions: mt.questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt })),
    })),
    after: proposal.microTests.map(({ microTest, questionIds }) => ({
      ...microTest,
      questions: questionIds.flatMap((id) => view.get(id) ?? []),
    })),
  };
}

/**
 * Enregistre un découpage : crée les nouveaux micro-tests après ceux qui sont conservés, y
 * déplace les questions (même id, même version) et efface les anciens micro-tests découpés.
 *
 * Tout est revérifié : propriétaire, règles de l'éditeur, et découpage exact des questions
 * actuelles. La campagne et ses micro-tests sont verrouillés (`FOR UPDATE`) avant le comptage des
 * assignments : un assignment que le bot est en train de créer est attendu puis compté. Si le
 * corpus a changé depuis la proposition (question ajoutée ou supprimée, micro-test envoyé),
 * `changed` et rien n'est modifié.
 */
export async function applySplit(
  ownerId: string,
  campaignId: string,
  input: unknown,
): Promise<ApplyOutcome> {
  const microTests = parseSplitGroups(input);
  if (!microTests) return { status: "invalid" };

  return getPrisma().$transaction(async (tx) => {
    if (!(await ownedCampaign(tx, ownerId, campaignId))) return { status: "notFound" };
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaignId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "MicroTest" WHERE "campaignId" = ${campaignId} AND "archivedAt" IS NULL FOR UPDATE`;

    const { splittable } = await splittableCorpus(tx, campaignId);
    const current = splittable.flatMap((mt) => mt.questions.map((q) => q.id));
    const errors = checkSplit(
      current,
      microTests.map((mt) => mt.questionIds),
    );
    if (errors.length > 0) return { status: "changed" };

    const last = await tx.microTest.aggregate({ where: { campaignId }, _max: { position: true } });
    let position = (last._max.position ?? -1) + 1;
    for (const { microTest, questionIds } of microTests) {
      const created = await tx.microTest.create({
        data: { ...microTest, campaignId, position: position++ },
        select: { id: true },
      });
      for (const [index, id] of questionIds.entries()) {
        await tx.question.update({
          where: { id },
          data: { microTestId: created.id, position: index },
        });
      }
    }
    // Les anciens micro-tests n'ont plus de question active, et aucun assignment.
    await tx.microTest.deleteMany({ where: { id: { in: splittable.map((mt) => mt.id) } } });
    return { status: "applied", microTestCount: microTests.length };
  });
}
