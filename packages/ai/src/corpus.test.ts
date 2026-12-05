import { describe, expect, it, vi } from "vitest";
import {
  AiGenerationError,
  CORPUS_SYSTEM_PROMPT,
  generateCorpus,
  validateCorpus,
  type GeneratedCorpus,
} from "./corpus";
import { FAKE_CORPUS } from "./fake";
import {
  AiUnavailableError,
  type AiCallUsage,
  type AiProvider,
  type AiRequest,
  type AiResult,
} from "./provider";

const PRODUCT = {
  name: "Covoit",
  description: "Une appli de covoiturage entre étudiants du même campus.",
  url: "https://covoit.example",
};
const USAGE: AiCallUsage = {
  model: "claude-haiku-5-5",
  inputTokens: 1200,
  outputTokens: 3000,
  costUsd: 0.0016,
};

type Step = AiResult<GeneratedCorpus> | Error;

/** Fournisseur simulé qui rejoue des réponses, et garde les demandes reçues. */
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

const ok = (output: GeneratedCorpus): Step => ({ status: "ok", output, usage: USAGE });

/** FAKE_CORPUS avec un choix unique à une seule option (invalide pour l'éditeur). */
const ONE_OPTION: GeneratedCorpus = {
  microTests: FAKE_CORPUS.microTests.map((mt, i) =>
    i === 1
      ? {
          ...mt,
          questions: mt.questions.map((q, j) => (j === 1 ? { ...q, options: ["Seul choix"] } : q)),
        }
      : mt,
  ),
};

async function run(provider: AiProvider) {
  const onUsage = vi.fn();
  const result = generateCorpus({ provider, model: "claude-haiku-5-5", product: PRODUCT, onUsage });
  return { result, onUsage };
}

describe("generateCorpus", () => {
  it("renvoie le brouillon validé quand le JSON est valide du premier coup", async () => {
    const { provider, requests } = scripted(ok(FAKE_CORPUS));
    const { result, onUsage } = await run(provider);

    const corpus = await result;
    expect(corpus.microTests).toHaveLength(2);
    expect(corpus.microTests[1]?.questions[1]).toEqual({
      type: "SINGLE",
      prompt: "Combien de temps l'inscription vous a-t-elle pris ?",
      options: ["Moins d'une minute", "1 à 3 minutes", "Plus de 3 minutes"],
      required: true,
    });
    expect(corpus.microTests[0]?.questions[0]?.options).toBeNull();
    expect(onUsage).toHaveBeenCalledExactlyOnceWith(USAGE);

    expect(requests[0]).toMatchObject({ model: "claude-haiku-5-5", system: CORPUS_SYSTEM_PROMPT });
    expect(requests[0]?.prompt).toContain(PRODUCT.description);
    expect(requests[0]?.prompt).toContain("<lien>https://covoit.example</lien>");
  });

  it("refait une tentative avec les erreurs quand le JSON est invalide, puis réussit", async () => {
    const { provider, requests } = scripted(ok(ONE_OPTION), ok(FAKE_CORPUS));
    const { result, onUsage } = await run(provider);

    expect((await result).microTests).toHaveLength(2);
    expect(requests).toHaveLength(2);
    expect(requests[1]?.prompt).toContain("Micro-test 2, question 2 : moins de 2 choix.");
    // Les deux appels ont été facturés : les deux sont enregistrés.
    expect(onUsage).toHaveBeenCalledTimes(2);
  });

  it("refait une tentative après une réponse hors schéma ou coupée", async () => {
    for (const first of ["invalid", "truncated"] as const) {
      const { provider, requests } = scripted(
        { status: first, detail: "x", usage: USAGE },
        ok(FAKE_CORPUS),
      );
      const { result } = await run(provider);
      await expect(result).resolves.toBeDefined();
      expect(requests[1]?.prompt).toContain("Corrige ces points");
    }
  });

  it("deux échecs donnent une erreur lisible, sans troisième appel", async () => {
    const { provider, requests } = scripted(ok(ONE_OPTION), ok(ONE_OPTION));
    const { result, onUsage } = await run(provider);

    const error = await result.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(AiGenerationError);
    expect(error).toMatchObject({ code: "invalidOutput" });
    expect((error as Error).message).toContain("moins de 2 choix");
    expect(requests).toHaveLength(2);
    expect(onUsage).toHaveBeenCalledTimes(2);
  });

  it("deux refus du modèle donnent le code refused", async () => {
    const refused: Step = { status: "refused", detail: "cyber", usage: USAGE };
    const { provider } = scripted(refused, refused);
    const { result } = await run(provider);
    await expect(result).rejects.toMatchObject({ code: "refused" });
  });

  it("service indisponible : erreur unavailable, sans nouvelle tentative ni usage", async () => {
    const { provider, requests } = scripted(new AiUnavailableError("API Claude : 529 overloaded"));
    const { result, onUsage } = await run(provider);

    await expect(result).rejects.toMatchObject({ code: "unavailable" });
    expect(requests).toHaveLength(1);
    expect(onUsage).not.toHaveBeenCalled();
  });
});

describe("validateCorpus", () => {
  it("accepte le corpus simulé", () => {
    expect(validateCorpus(FAKE_CORPUS).ok).toBe(true);
  });

  it("signale chaque problème précisément", () => {
    const corpus: GeneratedCorpus = {
      microTests: [
        {
          title: "",
          instructions: "",
          estimatedMinutes: 90,
          questions: [
            { type: "YESNO", prompt: "Q1 ?", options: [], required: true },
            { type: "MULTI", prompt: "Q2 ?", options: ["A", "a"], required: true },
          ],
        },
      ],
    };
    const result = validateCorpus(corpus);
    expect(result).toEqual({
      ok: false,
      errors: [
        "1 micro-tests : il en faut entre 2 et 6.",
        "Micro-test 1, title : champ vide.",
        "Micro-test 1, estimatedMinutes : durée hors de 1 à 30 minutes.",
        "Micro-test 1 : 2 questions, il en faut entre 3 et 5.",
        "Micro-test 1, question 2 : deux choix identiques.",
      ],
    });
  });
});
