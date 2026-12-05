import type { AnswerInput, QuestionKind } from "./answers";

/*
 * Page web de secours (W13) : traduit les valeurs d'un champ de formulaire en `AnswerInput`, la
 * même entrée que les boutons Discord. La vérification reste celle de `parseAnswer`.
 *
 * Valeurs attendues (`FormData.getAll`) : TEXT le texte ; RATING « 1 » à « 5 » ; YESNO « yes » ou
 * « no » ; SINGLE le numéro du choix ; MULTI les numéros des choix cochés. Rien de coché ou de
 * saisi : `skip` (refusé par `parseAnswer` si la question est obligatoire).
 */

const toIndex = (value: string) => (/^\d+$/.test(value) ? Number(value) : Number.NaN);

export function readWebAnswer(type: QuestionKind, values: readonly string[]): AnswerInput {
  const [first] = values;
  switch (type) {
    case "TEXT":
      return { kind: "text", text: first ?? "" };
    case "RATING":
      return first === undefined ? { kind: "skip" } : { kind: "rating", rating: toIndex(first) };
    case "YESNO":
      return first === "yes"
        ? { kind: "yesno", yes: true }
        : first === "no"
          ? { kind: "yesno", yes: false }
          : { kind: "skip" };
    case "SINGLE":
      return first === undefined ? { kind: "skip" } : { kind: "choice", index: toIndex(first) };
    case "MULTI":
      return { kind: "choices", indexes: values.map(toIndex) };
  }
}
