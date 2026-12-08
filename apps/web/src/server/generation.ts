import "server-only";
import {
  AiGenerationError,
  generateCorpus,
  generateMicroTest,
  generationConfig,
  importCorpus,
  type AiCallUsage,
  type AiGenerationErrorCode,
  type AiProvider,
  type DraftCorpus,
  type DraftMicroTest,
  type ImportedDocument,
  type ProductBrief,
} from "@microbeta/ai";
import { DEFAULT_GUIDANCE, removalMode, type GenerationGuidance } from "@microbeta/core";
import { getPrisma, Prisma } from "@microbeta/db";
import { randomUUID } from "node:crypto";
import { recordAiUsage } from "./ai-usage";
import { canStartAiOperation } from "./quota";

/*
 * Génération du corpus par l'IA, côté serveur seulement (`server-only`) : la clé API et le
 * fournisseur ne quittent jamais le serveur. Chaque appel IA est enregistré dans `AiUsage`.
 */

export type GenerationOutcome =
  | {
      status: "generated";
      microTestCount: number;
      /** En mode « remplacer » : micro-tests de l'ancien corpus supprimés et archivés. */
      replaced: { deleted: number; archived: number };
    }
  | { status: "notFound" }
  | { status: "notEmpty" }
  | { status: "quotaReached" }
  | { status: "failed"; code: AiGenerationErrorCode };

/** Micro-tests actifs de la campagne (le corpus est « vide » s'il n'y en a aucun). */
async function activeMicroTestCount(tx: Prisma.TransactionClient, campaignId: string) {
  return tx.microTest.count({ where: { campaignId, archivedAt: null } });
}

type AiOutcome<T> =
  | { status: "ok"; value: T; product: ProductBrief }
  | { status: "notFound" | "quotaReached" }
  | { status: "failed"; code: AiGenerationErrorCode };

/**
 * Une opération IA pour une campagne du porteur : vérifie la campagne et le quota du mois
 * (`core/quota.ts`), enregistre chaque appel facturé dans `AiUsage` (réussi ou non), et traduit
 * un échec de l'IA en `failed`. Génération, import et micro-test comptent comme `GENERATE` (un
 * type de plus demanderait un changement de schéma pour un même usage du quota).
 */
async function runAiOperation<T>(
  ownerId: string,
  campaignId: string,
  label: string,
  run: (product: ProductBrief, onUsage: (usage: AiCallUsage) => Promise<void>) => Promise<T>,
  precheck?: () => Promise<"notEmpty" | null>,
): Promise<AiOutcome<T> | { status: "notEmpty" }> {
  const campaign = await getPrisma().campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: { name: true, productDescription: true, productUrl: true },
  });
  if (!campaign) return { status: "notFound" };
  const refused = precheck ? await precheck() : null;
  if (refused) return { status: refused };
  if (!(await canStartAiOperation(ownerId))) return { status: "quotaReached" };

  const operation = { ownerId, campaignId, kind: "GENERATE" as const, operationId: randomUUID() };
  const product = {
    name: campaign.name,
    description: campaign.productDescription,
    url: campaign.productUrl,
  };
  try {
    const value = await run(product, (usage) => recordAiUsage(operation, usage));
    return { status: "ok", value, product };
  } catch (error) {
    if (error instanceof AiGenerationError) {
      console.error(`[ai] ${label} ${campaignId} : ${error.code}`, error.message);
      return { status: "failed", code: error.code };
    }
    throw error;
  }
}

/** Ce qu'il faut à l'IA pour produire un brouillon : la fiche du produit et l'enregistrement de l'usage. */
type DraftProducer = (
  product: ProductBrief,
  onUsage: (usage: AiCallUsage) => Promise<void>,
) => Promise<DraftCorpus>;

/**
 * Produit un brouillon de corpus par l'IA (génération ou import) et l'enregistre (micro-tests et
 * questions modifiables dans l'éditeur).
 *
 * - `empty` : seulement sur un corpus vide ;
 * - `replace` (#86) : l'ancien corpus est retiré après coup, chaque micro-test supprimé s'il n'a
 *   jamais été attribué, archivé sinon (`core.removalMode`, réponses conservées).
 *
 * L'appel IA se fait hors transaction (il peut durer une minute) : si l'IA échoue, rien ne change.
 * Avant d'enregistrer, la campagne est verrouillée et le corpus revérifié : deux opérations
 * lancées en même temps (double clic, deux onglets) n'en enregistrent qu'une.
 */
async function produceCampaignCorpus(
  ownerId: string,
  campaignId: string,
  label: string,
  produce: DraftProducer,
  mode: "empty" | "replace" = "empty",
): Promise<GenerationOutcome> {
  const prisma = getPrisma();
  const outcome = await runAiOperation(ownerId, campaignId, label, produce, async () =>
    mode === "empty" && (await activeMicroTestCount(prisma, campaignId)) > 0 ? "notEmpty" : null,
  );
  if (outcome.status !== "ok") return outcome;
  const draft = outcome.value;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaignId} FOR UPDATE`;
    const replaced = { deleted: 0, archived: 0 };
    if (mode === "empty") {
      if ((await activeMicroTestCount(tx, campaignId)) > 0) return { status: "notEmpty" as const };
    } else {
      const current = await tx.microTest.findMany({
        where: { campaignId, archivedAt: null },
        select: { id: true, _count: { select: { assignments: true } } },
      });
      const toArchive = current.filter((mt) => removalMode(mt._count.assignments) === "archive");
      const toDelete = current.filter((mt) => removalMode(mt._count.assignments) === "delete");
      await tx.microTest.updateMany({
        where: { id: { in: toArchive.map((mt) => mt.id) } },
        data: { archivedAt: new Date() },
      });
      await tx.microTest.deleteMany({ where: { id: { in: toDelete.map((mt) => mt.id) } } });
      replaced.archived = toArchive.length;
      replaced.deleted = toDelete.length;
    }

    const last = await tx.microTest.aggregate({ where: { campaignId }, _max: { position: true } });
    let position = (last._max.position ?? -1) + 1;
    for (const { microTest, questions } of draft.microTests) {
      await tx.microTest.create({
        data: {
          ...microTest,
          campaignId,
          position: position++,
          questions: {
            create: questions.map((q, index) => ({
              position: index,
              type: q.type,
              prompt: q.prompt,
              options: q.options ?? Prisma.DbNull,
              required: q.required,
            })),
          },
        },
      });
    }
    return {
      status: "generated" as const,
      microTestCount: draft.microTests.length,
      replaced,
    };
  });
}

export type MicroTestDraftOutcome =
  | { status: "generated"; draft: DraftMicroTest }
  | { status: "notFound" | "quotaReached" }
  | { status: "failed"; code: AiGenerationErrorCode };

/**
 * Génère un micro-test de plus pour le corpus (#86), sans l'enregistrer : il remplit le brouillon
 * de la page de création. L'IA reçoit les titres des micro-tests actifs pour ne pas les répéter.
 */
export async function generateMicroTestDraft(
  ownerId: string,
  campaignId: string,
  guidance: GenerationGuidance = DEFAULT_GUIDANCE,
  config: { provider: AiProvider; model: string } = generationConfig(),
): Promise<MicroTestDraftOutcome> {
  const existing = await getPrisma().microTest.findMany({
    where: { campaignId, archivedAt: null, campaign: { ownerId } },
    orderBy: { position: "asc" },
    select: { title: true },
  });
  const outcome = await runAiOperation(
    ownerId,
    campaignId,
    "génération d'un micro-test",
    (product, onUsage) =>
      generateMicroTest({
        ...config,
        product,
        existingTitles: existing.map((mt) => mt.title),
        guidance,
        onUsage,
      }),
  );
  if (outcome.status === "ok") return { status: "generated", draft: outcome.value };
  if (outcome.status === "notEmpty") return { status: "notFound" };
  return outcome;
}

/** Génère un brouillon à partir de la description du produit et des réglages du porteur (#75). */
export async function generateCampaignCorpus(
  ownerId: string,
  campaignId: string,
  config: { provider: AiProvider; model: string } = generationConfig(),
  /** Réglages du porteur, déjà validés par `core.parseGenerationGuidance`. */
  guidance: GenerationGuidance = DEFAULT_GUIDANCE,
  /** `replace` : régénère un corpus existant (#86). */
  mode: "empty" | "replace" = "empty",
): Promise<GenerationOutcome> {
  return produceCampaignCorpus(
    ownerId,
    campaignId,
    mode === "replace" ? "régénération du corpus" : "génération du corpus",
    (product, onUsage) => generateCorpus({ ...config, product, guidance, onUsage }),
    mode,
  );
}

/** Transforme le plan existant du porteur (texte déjà extrait du fichier) en brouillon (#76). */
export async function importCampaignCorpus(
  ownerId: string,
  campaignId: string,
  document: ImportedDocument,
  guidance: GenerationGuidance = DEFAULT_GUIDANCE,
  config: { provider: AiProvider; model: string } = generationConfig(),
): Promise<GenerationOutcome> {
  return produceCampaignCorpus(ownerId, campaignId, "import du corpus", (product, onUsage) =>
    importCorpus({ ...config, product, document, guidance, onUsage }),
  );
}
