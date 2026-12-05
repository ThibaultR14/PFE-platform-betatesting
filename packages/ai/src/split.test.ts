import { MICROTEST_QUESTIONS } from "@microbeta/core";
import { describe, expect, it, vi } from "vitest";
import { FakeProvider } from "./fake";
import type { AiCallUsage, AiProvider, AiRequest, AiResult } from "./provider";
import { AiGenerationError } from "./retry";
import {
  SPLIT_SYSTEM_PROMPT,
  splitIntoMicroTests,
  splitPrompt,
  validateSplit,
  type GeneratedSplit,
  type SplitQuestion,
} from "./split";

const PRODUCT = { name: "Covoit", description: "Covoiturage entre étudiants.", url: null };
const USAGE: AiCallUsage = { model: "m", inputTokens: 800, outputTokens: 400, costUsd: 0.0003 };

/** `n` questions réparties aujourd'hui dans un seul gros micro-test. */
const questions = (n: number): SplitQuestion[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `id-${i + 1}`,
    type: i % 2 === 0 ? "RATING" : "TEXT",
    prompt: `Question ${i + 1} ?`,
    options: null,
    currentMicroTest: "Tout le parcours",
  }));

const group = (title: string, ...questionRefs: string[]) => ({
  title,
  instructions: "Faites ceci.",
  estimatedMinutes: 5,
  questionRefs,
});

type Step = AiResult<GeneratedSplit> | Error;

function scripted(...steps: Step[]) {
  const requests: AiRequest<unknown>[] = [];
  const provider: AiProvider = {
    async generate<T>(request: AiRequest<T>): Promise<AiResult<T>> {
      requests.push(request as AiRequest<unknown>);
      const step = steps[requests.length - 1];
      if (!step) throw new Error("appel de trop");
      if (step instanceof Error) throw step;
      return step as unknown as AiResult<T>;
    },
  };
  return { provider, requests };
}

const ok = (output: GeneratedSplit): Step => ({ status: "ok", output, usage: USAGE });

const split = (provider: AiProvider, qs: SplitQuestion[], onUsage = vi.fn()) =>
  splitIntoMicroTests({ provider, model: "m", product: PRODUCT, questions: qs, onUsage });

/** Critère de l'issue : 3 à 5 questions par micro-test, aucune perdue ni en double. */
function expectExactSplit(
  result: { microTests: { questionIds: string[] }[] },
  qs: SplitQuestion[],
) {
  for (const { questionIds } of result.microTests) {
    expect(questionIds.length).toBeGreaterThanOrEqual(MICROTEST_QUESTIONS.min);
    expect(questionIds.length).toBeLessThanOrEqual(MICROTEST_QUESTIONS.max);
  }
  const all = result.microTests.flatMap((mt) => mt.questionIds);
  expect([...all].sort()).toEqual(qs.map((q) => q.id).sort());
}

describe("splitIntoMicroTests", () => {
  it("renvoie les micro-tests avec les ids réels des questions", async () => {
    const qs = questions(7);
    const { provider, requests } = scripted(
      ok({
        microTests: [
          group("Découverte", "q1", "q2", "q3"),
          group("Réservation", "q4", "q6", "q5", "q7"),
        ],
      }),
    );
    const onUsage = vi.fn();
    const result = await split(provider, qs, onUsage);

    expect(result.microTests).toEqual([
      {
        microTest: { title: "Découverte", instructions: "Faites ceci.", estimatedMinutes: 5 },
        questionIds: ["id-1", "id-2", "id-3"],
      },
      {
        microTest: { title: "Réservation", instructions: "Faites ceci.", estimatedMinutes: 5 },
        questionIds: ["id-4", "id-6", "id-5", "id-7"],
      },
    ]);
    expectExactSplit(result, qs);
    expect(onUsage).toHaveBeenCalledExactlyOnceWith(USAGE);
    expect(requests[0]?.system).toBe(SPLIT_SYSTEM_PROMPT);
    expect(requests[0]?.prompt).toContain('<question ref="q6" type="TEXT"');
    // Les vrais ids ne sont jamais envoyés au modèle.
    expect(requests[0]?.prompt).not.toContain("id-1");
  });

  it("refait un essai avec les erreurs quand une question est perdue, puis réussit", async () => {
    const qs = questions(6);
    const { provider, requests } = scripted(
      ok({ microTests: [group("A", "q1", "q2", "q3"), group("B", "q4", "q5")] }),
      ok({ microTests: [group("A", "q1", "q2", "q3"), group("B", "q4", "q5", "q6")] }),
    );
    const onUsage = vi.fn();
    const result = await split(provider, qs, onUsage);

    expectExactSplit(result, qs);
    expect(onUsage).toHaveBeenCalledTimes(2);
    expect(requests[1]?.prompt).toContain("La question q6 n'est dans aucun micro-test.");
    expect(requests[1]?.prompt).toContain("Micro-test 2 : 2 questions");
  });

  it("échoue après deux réponses invalides (doublon, référence inventée)", async () => {
    const bad = ok({
      microTests: [group("A", "q1", "q2", "q3"), group("B", "q3", "q4", "q5", "q6", "q99")],
    });
    const { provider } = scripted(bad, bad);
    const error = await split(provider, questions(6)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(AiGenerationError);
    expect((error as AiGenerationError).code).toBe("invalidOutput");
    expect((error as Error).message).toContain("q99 n'existe pas");
  });

  it("refuse un micro-test aux consignes invalides", () => {
    const validation = validateSplit(questions(3), {
      microTests: [{ ...group("", "q1", "q2", "q3"), estimatedMinutes: 90 }],
    });
    expect(validation).toEqual({
      ok: false,
      errors: [
        "Micro-test 1, title : champ vide.",
        "Micro-test 1, estimatedMinutes : durée hors de 1 à 30 minutes.",
      ],
    });
  });

  it("transmet un refus du modèle", async () => {
    const refused: Step = { status: "refused", detail: "cyber", usage: USAGE };
    const { provider } = scripted(refused, refused);
    await expect(split(provider, questions(4))).rejects.toMatchObject({ code: "refused" });
  });

  it("n'appelle pas le modèle sous 3 questions", async () => {
    const { provider, requests } = scripted();
    await expect(split(provider, questions(2))).rejects.toMatchObject({ code: "invalidOutput" });
    expect(requests).toHaveLength(0);
  });

  it.each([3, 8, 13, 21])(
    "le fournisseur simulé découpe %i questions sans en perdre",
    async (n) => {
      const qs = questions(n);
      expectExactSplit(await split(new FakeProvider(), qs), qs);
    },
  );
});

describe("splitPrompt", () => {
  it("donne le nombre de micro-tests attendu, les choix et les erreurs précédentes", () => {
    const qs: SplitQuestion[] = [
      ...questions(9),
      {
        id: "x",
        type: "SINGLE",
        prompt: "Votre rôle ?",
        options: ["Conducteur", "Passager"],
        currentMicroTest: 'Profil "complet"',
      },
    ];
    const prompt = splitPrompt(PRODUCT, qs, ["Corrige ceci."]);
    expect(prompt).toContain("Répartis ces 10 questions en 2 à 3 micro-tests.");
    expect(prompt).toContain(`micro-test="Profil 'complet'"`);
    expect(prompt).toContain("Choix : Conducteur | Passager");
    expect(prompt).toContain("- Corrige ceci.");
    expect(prompt).not.toContain("<lien>");
  });
});
