import "server-only";
import {
  AiGenerationError,
  generateCorpus,
  generationConfig,
  importCorpus,
  type AiCallUsage,
  type AiGenerationErrorCode,
  type AiProvider,
  type DraftCorpus,
  type ImportedDocument,
  type ProductBrief,
} from "@microbeta/ai";
import { DEFAULT_GUIDANCE, type GenerationGuidance } from "@microbeta/core";
import { getPrisma, Prisma } from "@microbeta/db";
import { randomUUID } from "node:crypto";
import { recordAiUsage } from "./ai-usage";
import { canStartAiOperation } from "./quota";

/*
 * Génération du corpus par l'IA, côté serveur seulement (`server-only`) : la clé API et le
 * fournisseur ne quittent jamais le serveur. Chaque appel IA est enregistré dans `AiUsage`.
 */

export type GenerationOutcome =
  | { status: "generated"; microTestCount: number }
  | { status: "notFound" }
  | { status: "notEmpty" }
  | { status: "quotaReached" }
  | { status: "failed"; code: AiGenerationErrorCode };

/** Micro-tests actifs de la campagne (le corpus est « vide » s'il n'y en a aucun). */
async function activeMicroTestCount(tx: Prisma.TransactionClient, campaignId: string) {
  return tx.microTest.count({ where: { campaignId, archivedAt: null } });
}

/** Ce qu'il faut à l'IA pour produire un brouillon : la fiche du produit et l'enregistrement de l'usage. */
type DraftProducer = (
  product: ProductBrief,
  onUsage: (usage: AiCallUsage) => Promise<void>,
) => Promise<DraftCorpus>;

/**
 * Produit un brouillon de corpus par l'IA (génération ou import) pour une campagne du porteur
 * dont le corpus est vide, et l'enregistre (micro-tests et questions modifiables dans l'éditeur).
 *
 * L'appel IA se fait hors transaction (il peut durer une minute). Avant d'enregistrer, la
 * campagne est verrouillée et le corpus revérifié : deux opérations lancées en même temps
 * (double clic, deux onglets) n'en enregistrent qu'une.
 *
 * Refusé (`quotaReached`) si le porteur a épuisé ses opérations IA du mois (`core/quota.ts`).
 */
async function produceCampaignCorpus(
  ownerId: string,
  campaignId: string,
  label: string,
  produce: DraftProducer,
): Promise<GenerationOutcome> {
  const prisma = getPrisma();
  const campaign = await prisma.campaign.findFirst({
    where: { id: campaignId, ownerId },
    select: { id: true, name: true, productDescription: true, productUrl: true },
  });
  if (!campaign) return { status: "notFound" };
  if ((await activeMicroTestCount(prisma, campaignId)) > 0) return { status: "notEmpty" };
  if (!(await canStartAiOperation(ownerId))) return { status: "quotaReached" };

  // Génération et import comptent tous deux comme une opération GENERATE (pas de type IMPORT :
  // il demanderait un changement de schéma pour un même usage du quota).
  const operation = { ownerId, campaignId, kind: "GENERATE" as const, operationId: randomUUID() };
  let draft: DraftCorpus;
  try {
    draft = await produce(
      { name: campaign.name, description: campaign.productDescription, url: campaign.productUrl },
      // Chaque appel facturé, réussi ou non.
      (usage) => recordAiUsage(operation, usage),
    );
  } catch (error) {
    if (error instanceof AiGenerationError) {
      console.error(`[ai] ${label} ${campaignId} : ${error.code}`, error.message);
      return { status: "failed", code: error.code };
    }
    throw error;
  }

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Campaign" WHERE id = ${campaignId} FOR UPDATE`;
    if ((await activeMicroTestCount(tx, campaignId)) > 0) return { status: "notEmpty" as const };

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
    return { status: "generated" as const, microTestCount: draft.microTests.length };
  });
}

/** Génère un brouillon à partir de la description du produit et des réglages du porteur (#75). */
export async function generateCampaignCorpus(
  ownerId: string,
  campaignId: string,
  config: { provider: AiProvider; model: string } = generationConfig(),
  /** Réglages du porteur, déjà validés par `core.parseGenerationGuidance`. */
  guidance: GenerationGuidance = DEFAULT_GUIDANCE,
): Promise<GenerationOutcome> {
  return produceCampaignCorpus(ownerId, campaignId, "génération du corpus", (product, onUsage) =>
    generateCorpus({ ...config, product, guidance, onUsage }),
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
