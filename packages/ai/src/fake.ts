import type { GeneratedCorpus } from "./corpus";
import type { AiProvider, AiRequest, AiResult } from "./provider";

/** Modèle inscrit dans `AiUsage` pour les appels simulés. */
export const FAKE_MODEL = "fake";

/** Corpus fixe et valide, renvoyé par le fournisseur simulé. */
export const FAKE_CORPUS: GeneratedCorpus = {
  microTests: [
    {
      title: "Première impression",
      instructions:
        "Ouvrez le produit et parcourez l'écran d'accueil pendant deux minutes, sans rien créer.",
      estimatedMinutes: 4,
      questions: [
        {
          type: "RATING",
          prompt:
            "À quel point avez-vous compris à quoi sert le produit ? (1 = pas du tout, 5 = tout à fait)",
          options: [],
          required: true,
        },
        {
          type: "YESNO",
          prompt: "Avez-vous envie d'aller plus loin ?",
          options: [],
          required: true,
        },
        { type: "TEXT", prompt: "Qu'est-ce qui vous a surpris ?", options: [], required: false },
      ],
    },
    {
      title: "Inscription",
      instructions: "Créez un compte, puis complétez votre profil.",
      estimatedMinutes: 5,
      questions: [
        {
          type: "RATING",
          prompt: "L'inscription a-t-elle été facile ? (1 = très difficile, 5 = très facile)",
          options: [],
          required: true,
        },
        {
          type: "SINGLE",
          prompt: "Combien de temps l'inscription vous a-t-elle pris ?",
          options: ["Moins d'une minute", "1 à 3 minutes", "Plus de 3 minutes"],
          required: true,
        },
        {
          type: "MULTI",
          prompt: "Qu'est-ce qui vous a gêné ?",
          options: ["Trop de champs", "Textes peu clairs", "Erreurs", "Rien"],
          required: true,
        },
      ],
    },
  ],
};

/**
 * Fournisseur simulé : renvoie `FAKE_CORPUS` sans appel réseau. Seulement pour les tests E2E
 * (`AI_PROVIDER=fake`) et le développement sans clé API.
 */
export class FakeProvider implements AiProvider {
  async generate<T>(request: AiRequest<T>): Promise<AiResult<T>> {
    const usage = { model: FAKE_MODEL, inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const parsed = request.schema.safeParse(FAKE_CORPUS);
    return parsed.success
      ? { status: "ok", output: parsed.data, usage }
      : { status: "invalid", detail: "FAKE_CORPUS ne correspond pas au schéma demandé", usage };
  }
}
