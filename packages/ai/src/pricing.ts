/**
 * Prix par modèle. Claude : prix publics de l'API Claude (dollars par million de tokens), relevés le 2026-12-02.
 * À mettre à jour si les tarifs changent : `AiUsage.costUsd` est calculé ici, une fois pour toutes.
 */
interface ModelPrice {
  input: number;
  output: number;
  /** Prix au-delà d'un certain nombre de tokens d'entrée par requête (Haiku 5.5). */
  longContext?: { aboveInputTokens: number; input: number; output: number };
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    longContext: { aboveInputTokens: 100_000, input: 0.5, output: 2.5 },
  },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-opus-5-5": { input: 4, output: 20 },
  // Offres gratuites (Groq, Gemini) : rien n'est facturé, mais les tokens restent comptés.
  "openai/gpt-oss-120b": { input: 0, output: 0 },
  "openai/gpt-oss-20b": { input: 0, output: 0 },
  "gemini-3.8-flash": { input: 0, output: 0 },
  "gemini-3.5-flash-lite": { input: 0, output: 0 },
};

/** Coût d'un appel en dollars. Un modèle inconnu lève une erreur : on ne veut pas de coût faux. */
export function costUsd(model: string, inputTokens: number, outputTokens: number): number {
  const price = MODEL_PRICES[model];
  if (!price) {
    throw new Error(
      `Prix inconnu pour le modèle ${model} : ajoutez-le dans packages/ai/src/pricing.ts`,
    );
  }
  const rates =
    price.longContext && inputTokens > price.longContext.aboveInputTokens
      ? price.longContext
      : price;
  return (inputTokens * rates.input + outputTokens * rates.output) / 1_000_000;
}
