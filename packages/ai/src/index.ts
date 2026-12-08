import { AnthropicProvider } from "./anthropic";
import { FakeProvider, FAKE_MODEL } from "./fake";
import { OPENAI_COMPATIBLE, OpenAiCompatibleProvider } from "./openai-compatible";
import { MODEL_PRICES } from "./pricing";
import type { AiProvider } from "./provider";

export { AnthropicProvider } from "./anthropic";
export {
  AiGenerationError,
  CORPUS_LIMITS,
  CORPUS_SYSTEM_PROMPT,
  corpusSystemPrompt,
  GENERATION_ATTEMPTS,
  GeneratedCorpusSchema,
  corpusPrompt,
  generateCorpus,
  validateCorpus,
  type AiGenerationErrorCode,
  type CorpusValidation,
  type DraftCorpus,
  type GeneratedCorpus,
  type ProductBrief,
} from "./corpus";
export { FAKE_CORPUS, FAKE_MODEL, FakeProvider, fakeCorpus, fakeSplit } from "./fake";
export {
  generateMicroTest,
  microTestPrompt,
  microTestSystemPrompt,
  type DraftMicroTest,
} from "./microtest";
export {
  IMPORT_RANGE,
  importCorpus,
  importPrompt,
  importSystemPrompt,
  type ImportedDocument,
} from "./import";
export {
  GeneratedSplitSchema,
  SPLIT_SYSTEM_PROMPT,
  questionRef,
  splitIntoMicroTests,
  splitPrompt,
  validateSplit,
  type GeneratedSplit,
  type SplitProposal,
  type SplitQuestion,
} from "./split";
export {
  OPENAI_COMPATIBLE,
  OpenAiCompatibleProvider,
  type OpenAiCompatibleConfig,
  type OpenAiCompatibleName,
} from "./openai-compatible";
export { MODEL_PRICES, costUsd } from "./pricing";
export {
  AiUnavailableError,
  type AiCallUsage,
  type AiProvider,
  type AiRequest,
  type AiResult,
} from "./provider";

/** Modèle Claude par défaut, si `AI_PROVIDER=anthropic` (clé payante). */
export const DEFAULT_ANTHROPIC_MODEL = "claude-haiku-5-5";

/** Fournisseur par défaut : offre gratuite de Groq (docs/decisions.md, 2026-12-05). */
export const DEFAULT_PROVIDER = "groq";

export const AI_PROVIDERS = ["groq", "gemini", "anthropic", "fake"] as const;
export type AiProviderName = (typeof AI_PROVIDERS)[number];

/**
 * Fournisseur et modèle de génération, d'après l'environnement :
 * - `AI_PROVIDER` : `groq` (défaut, gratuit), `gemini` (gratuit), `anthropic` (payant) ou `fake`
 *   (simulé : tests E2E, développement sans clé) ;
 * - `AI_GENERATE_MODEL` : modèle du fournisseur, parmi ceux dont le prix est connu.
 */
export function generationConfig(env: NodeJS.ProcessEnv = process.env): {
  provider: AiProvider;
  model: string;
} {
  const name = env.AI_PROVIDER || DEFAULT_PROVIDER;
  if (!isProviderName(name)) {
    throw new Error(`AI_PROVIDER=${name} : attendu ${AI_PROVIDERS.join(", ")}.`);
  }
  if (name === "fake") return { provider: new FakeProvider(), model: FAKE_MODEL };

  const defaultModel =
    name === "anthropic" ? DEFAULT_ANTHROPIC_MODEL : OPENAI_COMPATIBLE[name].defaultModel;
  const model = env.AI_GENERATE_MODEL || defaultModel;
  if (!MODEL_PRICES[model]) {
    throw new Error(`AI_GENERATE_MODEL=${model} : prix inconnu (packages/ai/src/pricing.ts).`);
  }
  const provider =
    name === "anthropic"
      ? new AnthropicProvider()
      : new OpenAiCompatibleProvider(OPENAI_COMPATIBLE[name]);
  return { provider, model };
}

function isProviderName(name: string): name is AiProviderName {
  return (AI_PROVIDERS as readonly string[]).includes(name);
}
