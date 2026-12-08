import type { BankQuestion } from "./question-bank";

/**
 * Modèles de départ de la page de création d'un micro-test (#82). Choisir un modèle préremplit
 * les questions du brouillon, que le porteur modifie ensuite. Chaque question respecte les règles
 * de `core.parseQuestionInput` (vérifié par apps/web/src/server/question-bank.test.ts).
 * Leurs noms et descriptions sont dans `fr.web.microTestNew.starters`.
 */

export type StarterId = "blank" | "quick" | "quiz" | "ratings" | "open";

export type StarterQuestion = Omit<BankQuestion, "id" | "category">;

export interface MicroTestStarter {
  id: StarterId;
  /** Titre proposé si le porteur n'en a pas encore saisi. */
  title: string;
  questions: readonly StarterQuestion[];
}

export const MICROTEST_STARTERS: readonly MicroTestStarter[] = [
  { id: "blank", title: "", questions: [] },
  {
    id: "quick",
    title: "Avis rapide",
    questions: [
      {
        type: "RATING",
        prompt:
          "À quel point cette étape a-t-elle été facile ? (1 = très difficile, 5 = très facile)",
        required: true,
      },
      { type: "YESNO", prompt: "Avez-vous réussi à aller jusqu'au bout ?", required: true },
      { type: "TEXT", prompt: "Qu'est-ce qui vous a bloqué ou ralenti ?", required: false },
    ],
  },
  {
    id: "quiz",
    title: "Questionnaire à choix",
    questions: [
      {
        type: "SINGLE",
        prompt: "Quelle fonctionnalité avez-vous utilisée en premier ?",
        options: ["Choix 1", "Choix 2", "Choix 3"],
        required: true,
      },
      {
        type: "MULTI",
        prompt: "Qu'est-ce qui vous a gêné ?",
        options: ["Lenteur", "Textes peu clairs", "Bug ou erreur", "Rien"],
        required: true,
      },
      {
        type: "SINGLE",
        prompt: "Combien de temps cette étape vous a-t-elle pris ?",
        options: ["Moins d'une minute", "1 à 3 minutes", "Plus de 3 minutes"],
        required: true,
      },
    ],
  },
  {
    id: "ratings",
    title: "Notes",
    questions: [
      {
        type: "RATING",
        prompt: "L'interface est-elle claire ? (1 = pas du tout, 5 = tout à fait)",
        required: true,
      },
      {
        type: "RATING",
        prompt: "L'application est-elle rapide ? (1 = très lente, 5 = très rapide)",
        required: true,
      },
      {
        type: "RATING",
        prompt: "Êtes-vous satisfait de cette étape ? (1 = pas du tout, 5 = tout à fait)",
        required: true,
      },
    ],
  },
  {
    id: "open",
    title: "Questionnaire libre",
    questions: [
      { type: "TEXT", prompt: "Qu'avez-vous compris de ce que fait le produit ?", required: true },
      { type: "TEXT", prompt: "Qu'est-ce qui vous a plu ?", required: false },
      { type: "TEXT", prompt: "Qu'est-ce que vous changeriez ?", required: false },
    ],
  },
];
