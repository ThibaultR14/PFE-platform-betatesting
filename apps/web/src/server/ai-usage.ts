import "server-only";
import type { AiCallUsage } from "@microbeta/ai";
import { getPrisma, Prisma } from "@microbeta/db";

/** Enregistre un appel IA facturé (réussi ou non) dans `AiUsage` (CLAUDE.md : chaque appel). */
export async function recordAiUsage(
  ownerId: string,
  campaignId: string,
  kind: "GENERATE" | "SPLIT",
  usage: AiCallUsage,
) {
  await getPrisma().aiUsage.create({
    data: {
      userId: ownerId,
      campaignId,
      kind,
      model: usage.model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      costUsd: new Prisma.Decimal(usage.costUsd.toFixed(6)),
    },
  });
}
