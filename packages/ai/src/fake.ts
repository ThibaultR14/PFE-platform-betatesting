import { QUESTION_KINDS, evenSplit, type QuestionKind } from "@microbeta/core";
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

/** Contenu d'une balise du prompt (`<nom>…</nom>`), ou `undefined`. */
function promptTag(prompt: string, name: string): string | undefined {
  const start = prompt.indexOf(`<${name}>`);
  const end = prompt.indexOf(`</${name}>`, start);
  return start === -1 || end === -1 ? undefined : prompt.slice(start + name.length + 2, end).trim();
}

function fakeQuestion(type: QuestionKind, index: number, prompt?: string) {
  const choices = type === "SINGLE" || type === "MULTI";
  return {
    type,
    prompt: prompt ?? `Question ${index + 1} (${type})`,
    options: choices ? ["Oui, tout à fait", "Plutôt", "Pas du tout"] : [],
    required: type !== "TEXT",
  };
}

/**
 * Génération simulée. Sans réglage du porteur : `FAKE_CORPUS`. Avec des réglages (#75), relus
 * dans les balises du prompt : un corpus qui les respecte (nombre de micro-tests, durée, types
 * autorisés) et qui cite les consignes, pour vérifier sans réseau qu'elles arrivent à l'IA.
 */
export function fakeCorpus(prompt: string): GeneratedCorpus {
  const imported = fakeImport(prompt);
  if (imported) return imported;
  const count = Number(promptTag(prompt, "nombre_de_micro_tests"));
  const minutes = Number(promptTag(prompt, "duree_minutes"));
  const listed = (promptTag(prompt, "types_autorises") ?? "").split(",");
  const types = QUESTION_KINDS.filter((kind) => listed.includes(kind));
  const notes = promptTag(prompt, "consignes");
  const guided =
    Number.isInteger(count) ||
    (types.length > 0 && types.length < QUESTION_KINDS.length) ||
    (Number.isInteger(minutes) && minutes !== 5) ||
    notes !== undefined;
  if (!guided) return FAKE_CORPUS;

  const allowed = types.length > 0 ? types : [...QUESTION_KINDS];
  return {
    microTests: Array.from(
      { length: Number.isInteger(count) ? count : FAKE_CORPUS.microTests.length },
      (_, i) => ({
        title: `Étape ${i + 1}`,
        instructions: notes
          ? `Selon vos consignes : ${notes.slice(0, 200)}`
          : "Suivez le parcours indiqué, puis répondez aux questions.",
        estimatedMinutes: Number.isInteger(minutes) ? minutes : 5,
        questions: [0, 1, 2].map((j) => fakeQuestion(allowed[(i * 3 + j) % allowed.length]!, j)),
      }),
    ),
  };
}

/**
 * Import simulé (#76) : chaque ligne non vide du document (première cellule d'une rangée de
 * tableur) devient une question, par groupes de 3 à 5 dans l'ordre. `null` sans `<document>`.
 */
function fakeImport(prompt: string): GeneratedCorpus | null {
  const open = prompt.indexOf("<document");
  const close = prompt.indexOf("</document>");
  if (open === -1 || close === -1) return null;
  const lines = prompt
    .slice(prompt.indexOf(">", open) + 1, close)
    .split(/\r?\n/)
    .map((line) => (line.split("|")[0] ?? "").trim())
    .filter((line) => line !== "")
    .slice(0, 75);
  while (lines.length < 3) lines.push("Avez-vous un commentaire ?");
  const listed = (promptTag(prompt, "types_autorises") ?? "").split(",");
  const allowed = QUESTION_KINDS.filter((kind) => listed.includes(kind));
  const type: QuestionKind =
    allowed.includes("TEXT") || allowed.length === 0 ? "TEXT" : allowed[0]!;
  return {
    microTests: evenSplit(lines).map((group, i) => ({
      title: `Partie ${i + 1}`,
      instructions: "Suivez le plan importé, puis répondez aux questions.",
      estimatedMinutes: 5,
      questions: group.map((line, j) => fakeQuestion(type, j, line.slice(0, 500))),
    })),
  };
}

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
 * Fournisseur simulé : renvoie `fakeCorpus` (ou `fakeSplit` pour un découpage) sans appel réseau. Seulement pour les tests E2E
 * (`AI_PROVIDER=fake`) et le développement sans clé API.
 */
export class FakeProvider implements AiProvider {
  async generate<T>(request: AiRequest<T>): Promise<AiResult<T>> {
    const usage = { model: FAKE_MODEL, inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const output =
      (request.schema as unknown) === GeneratedSplitSchema
        ? fakeSplit(request.prompt)
        : fakeCorpus(request.prompt);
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
