import { DEFAULT_GUIDANCE, type GenerationGuidance } from "@microbeta/core";
import {
  GeneratedCorpusSchema,
  corpusPrompt,
  corpusSystemPrompt,
  validateCorpus,
  type DraftCorpus,
  type ProductBrief,
} from "./corpus";
import type { AiCallUsage, AiProvider } from "./provider";
import { generateWithRetry } from "./retry";

/*
 * Un seul micro-test généré pour compléter un corpus existant (#86). Même sortie et même
 * validation que la génération du corpus, avec exactement un micro-test. La demande du porteur
 * arrive comme ses consignes (`guidance.notes`).
 */

export type DraftMicroTest = DraftCorpus["microTests"][number];

const ADD_RULES = `Ajout à un plan existant :
- Tu prépares un seul micro-test, qui s'ajoute au plan déjà écrit (balise <micro_tests_existants>) : ne répète pas ce que ces micro-tests couvrent déjà.
- Les consignes du créateur (balise <consignes>) disent ce que ce micro-test doit couvrir. Sans consigne, propose l'étape la plus utile qui manque au plan.`;

const singleMicroTest = (guidance: GenerationGuidance): GenerationGuidance => ({
  ...guidance,
  microTestCount: 1,
});

/** Message système : les règles de la génération pour un seul micro-test, puis celles de l'ajout. */
export function microTestSystemPrompt(guidance: GenerationGuidance = DEFAULT_GUIDANCE): string {
  return `${corpusSystemPrompt(singleMicroTest(guidance))}\n\n${ADD_RULES}`;
}

/** Message utilisateur : la fiche du produit et les réglages, puis les titres déjà au plan. */
export function microTestPrompt(
  product: ProductBrief,
  existingTitles: readonly string[],
  previousErrors: readonly string[] = [],
  guidance: GenerationGuidance = DEFAULT_GUIDANCE,
): string {
  const base = corpusPrompt(product, previousErrors, singleMicroTest(guidance)).replace(
    "Prépare le plan de test de ce produit.",
    "Prépare un micro-test de plus pour le plan de test de ce produit.",
  );
  const existing =
    existingTitles.length > 0
      ? existingTitles.map((title) => `- ${title.replace(/[<>]/g, "")}`).join("\n")
      : "(aucun)";
  return `${base}\n\n<micro_tests_existants>\n${existing}\n</micro_tests_existants>`;
}

/** Génère un micro-test à ajouter au corpus (titre, consignes, durée, questions), sans l'enregistrer. */
export async function generateMicroTest({
  provider,
  model,
  product,
  existingTitles,
  guidance = DEFAULT_GUIDANCE,
  onUsage,
  maxTokens = 8_000,
}: {
  provider: AiProvider;
  model: string;
  product: ProductBrief;
  existingTitles: readonly string[];
  guidance?: GenerationGuidance;
  onUsage: (usage: AiCallUsage) => Promise<void> | void;
  maxTokens?: number;
}): Promise<DraftMicroTest> {
  const single = singleMicroTest(guidance);
  const draft = await generateWithRetry({
    provider,
    model,
    system: microTestSystemPrompt(single),
    prompt: (previousErrors) => microTestPrompt(product, existingTitles, previousErrors, single),
    schema: GeneratedCorpusSchema,
    validate: (corpus) => validateCorpus(corpus, single),
    onUsage,
    maxTokens,
    label: "Génération d'un micro-test",
  });
  const [microTest] = draft.microTests;
  if (!microTest) throw new Error("validateCorpus a accepté un corpus sans micro-test");
  return microTest;
}
