import "server-only";
import type { AiCallUsage } from "@microbeta/ai";
import { getPrisma, Prisma } from "@microbeta/db";

/**
 * Enregistre un appel IA facturé (réussi ou non) dans `AiUsage` (CLAUDE.md : chaque appel).
 * `operationId` est le même pour tous les appels d'une opération (un clic) : le quota mensuel
 * compte les opérations, pas les appels.
 */
export async function recordAiUsage(
  operation: {
    ownerId: string;
    campaignId: string;
    kind: "GENERATE" | "SPLIT";
    operationId: string;
  },
  usage: AiCallUsage,
) {
  const { ownerId, campaignId, kind, operationId } = operation;
  await getPrisma().aiUsage.create({
    data: {
      userId: ownerId,
      campaignId,
      kind,
      operationId,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd: new Prisma.Decimal(usage.costUsd.toFixed(6)),
    },
  });
}
