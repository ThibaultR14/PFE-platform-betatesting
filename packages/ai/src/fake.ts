import { evenSplit } from "@microbeta/core";
import type { GeneratedCorpus } from "./corpus";
import type { AiProvider, AiRequest, AiResult } from "./provider";
import { GeneratedSplitSchema, type GeneratedSplit } from "./split";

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
 * Découpage simulé : les références de la demande (`ref="q1"`…), dans l'ordre, en groupes de
 * 3 à 5 (`core.evenSplit`).
 */
export function fakeSplit(prompt: string): GeneratedSplit {
  const refs = [...prompt.matchAll(/ref="(q\d+)"/g)].map((match) => match[1] ?? "");
  return {
    microTests: evenSplit(refs).map((questionRefs, i) => ({
      title: `Étape ${i + 1}`,
      instructions: "Suivez le parcours indiqué, puis répondez aux questions.",
      estimatedMinutes: 5,
      questionRefs,
    })),
  };
}

/**
 * Fournisseur simulé : renvoie `FAKE_CORPUS` (ou `fakeSplit` pour un découpage) sans appel réseau. Seulement pour les tests E2E
 * (`AI_PROVIDER=fake`) et le développement sans clé API.
 */
export class FakeProvider implements AiProvider {
  async generate<T>(request: AiRequest<T>): Promise<AiResult<T>> {
    const usage = { model: FAKE_MODEL, inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const output =
      (request.schema as unknown) === GeneratedSplitSchema
        ? fakeSplit(request.prompt)
        : FAKE_CORPUS;
    const parsed = request.schema.safeParse(output);
    return parsed.success
      ? { status: "ok", output: parsed.data, usage }
      : {
          status: "invalid",
          detail: "la réponse simulée ne correspond pas au schéma demandé",
          usage,
        };
  }
}
