/**
 * Banque de questions types, proposée dans l'éditeur (« Insérer depuis la banque »).
 * Une question insérée est copiée dans le micro-test : la modifier ne change pas la banque.
 * Les libellés des catégories sont dans `fr.web.questionBank.categories`.
 * Chaque question respecte les règles de `core.parseQuestionInput` (vérifié par un test).
 */

export type BankCategory =
  "ease" | "satisfaction" | "recommendation" | "understanding" | "feedback" | "context";

export interface BankQuestion {
  /** Identifiant stable, utilisé par l'action d'insertion. */
  id: string;
  category: BankCategory;
  type: "TEXT" | "RATING" | "SINGLE" | "MULTI" | "YESNO";
  prompt: string;
  options?: readonly string[];
  required: boolean;
}

export const BANK_CATEGORIES: readonly BankCategory[] = [
  "ease",
  "satisfaction",
  "recommendation",
  "understanding",
  "feedback",
  "context",
];

export const QUESTION_BANK: readonly BankQuestion[] = [
  {
    id: "ease-rating",
    category: "ease",
    type: "RATING",
    prompt: "À quel point cette étape a-t-elle été facile ? (1 = très difficile, 5 = très facile)",
    required: true,
  },
  {
    id: "ease-completed",
    category: "ease",
    type: "YESNO",
    prompt: "Avez-vous réussi à aller jusqu'au bout ?",
    required: true,
  },
  {
    id: "ease-blockers",
    category: "ease",
    type: "TEXT",
    prompt: "Qu'est-ce qui vous a bloqué ou ralenti ?",
    required: false,
  },
  {
    id: "ease-pain-points",
    category: "ease",
    type: "MULTI",
    prompt: "Qu'est-ce qui vous a gêné ?",
    options: [
      "Lenteur",
      "Textes peu clairs",
      "Bug ou erreur",
      "Navigation compliquée",
      "Rien de particulier",
    ],
    required: true,
  },
  {
    id: "satisfaction-rating",
    category: "satisfaction",
    type: "RATING",
    prompt:
      "Dans l'ensemble, êtes-vous satisfait de cette étape ? (1 = pas du tout, 5 = tout à fait)",
    required: true,
  },
  {
    id: "satisfaction-expectations",
    category: "satisfaction",
    type: "SINGLE",
    prompt: "Le résultat correspondait-il à ce que vous attendiez ?",
    options: ["Oui, tout à fait", "En partie", "Non, pas du tout"],
    required: true,
  },
  {
    id: "satisfaction-liked",
    category: "satisfaction",
    type: "TEXT",
    prompt: "Qu'avez-vous le plus apprécié ?",
    required: false,
  },
  {
    id: "recommendation-nps",
    category: "recommendation",
    type: "SINGLE",
    prompt:
      "Sur une échelle de 0 à 10, quelle est la probabilité que vous recommandiez ce produit à un ami ou un collègue ?",
    options: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
    required: true,
  },
  {
    id: "recommendation-yesno",
    category: "recommendation",
    type: "YESNO",
    prompt: "Recommanderiez-vous ce produit à un proche ?",
    required: true,
  },
  {
    id: "recommendation-usage",
    category: "recommendation",
    type: "SINGLE",
    prompt: "Utiliseriez-vous ce produit ?",
    options: ["Oui, régulièrement", "De temps en temps", "Probablement pas"],
    required: true,
  },
  {
    id: "understanding-task",
    category: "understanding",
    type: "YESNO",
    prompt: "Avez-vous compris ce qu'on attendait de vous ?",
    required: true,
  },
  {
    id: "understanding-purpose",
    category: "understanding",
    type: "TEXT",
    prompt: "En une phrase, à quoi sert ce produit selon vous ?",
    required: true,
  },
  {
    id: "feedback-first-change",
    category: "feedback",
    type: "TEXT",
    prompt: "Que changeriez-vous en premier ?",
    required: false,
  },
  {
    id: "feedback-anything-else",
    category: "feedback",
    type: "TEXT",
    prompt: "Un dernier commentaire ?",
    required: false,
  },
  {
    id: "context-device",
    category: "context",
    type: "SINGLE",
    prompt: "Sur quel appareil testez-vous ?",
    options: ["iPhone", "Android", "Ordinateur", "Tablette"],
    required: true,
  },
  {
    id: "context-familiarity",
    category: "context",
    type: "SINGLE",
    prompt: "Utilisez-vous déjà un produit similaire ?",
    options: ["Oui, souvent", "Oui, parfois", "Non, jamais"],
    required: true,
  },
];

/** La question type, ou `undefined` si l'identifiant n'existe pas. */
export function bankQuestion(id: string): BankQuestion | undefined {
  return QUESTION_BANK.find((question) => question.id === id);
}
