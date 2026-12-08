import { describe, expect, it, vi } from "vitest";
import {
  AiGenerationError,
  CORPUS_SYSTEM_PROMPT,
  corpusPrompt,
  corpusSystemPrompt,
  generateCorpus,
  validateCorpus,
  type GeneratedCorpus,
} from "./corpus";
import { DEFAULT_GUIDANCE, type GenerationGuidance } from "@microbeta/core";
import { FAKE_CORPUS, FakeProvider, fakeCorpus } from "./fake";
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

describe("génération guidée par le porteur (#75)", () => {
  const GUIDED: GenerationGuidance = {
    notes: "Concentrez-vous sur la réservation d'un trajet.",
    microTestCount: 3,
    minutes: 8,
    questionTypes: ["RATING", "YESNO"],
    tone: "vous",
  };

  it("sans réglage, le message système reste celui par défaut, en tutoiement", () => {
    expect(corpusSystemPrompt(DEFAULT_GUIDANCE)).toBe(CORPUS_SYSTEM_PROMPT);
    expect(CORPUS_SYSTEM_PROMPT).toContain("Tutoie le testeur.");
    expect(CORPUS_SYSTEM_PROMPT).toContain("Prévois 2 à 6 micro-tests");
  });

  it("le message système suit les réglages : nombre, durée, types, ton", () => {
    const system = corpusSystemPrompt(GUIDED);
    expect(system).toContain("Prévois exactement 3 micro-tests.");
    expect(system).toContain("dure environ 8 minutes");
    expect(system).toContain("Types de question autorisés (n'en utilise aucun autre)");
    expect(system).toContain("RATING : note de 1 à 5");
    expect(system).not.toContain("SINGLE :");
    expect(system).not.toContain("TEXT :");
    expect(system).toContain("Vouvoie le testeur.");
    expect(system).toContain('"options" est toujours une liste vide.');
  });

  it("les consignes vont dans le message utilisateur, encadrées comme des données", () => {
    const prompt = corpusPrompt(PRODUCT, [], GUIDED);
    expect(prompt).toContain(
      ["<consignes>", "Concentrez-vous sur la réservation d'un trajet.", "</consignes>"].join("\n"),
    );
    expect(prompt).toContain("<nombre_de_micro_tests>3</nombre_de_micro_tests>");
    expect(prompt).toContain("<types_autorises>RATING,YESNO</types_autorises>");
    expect(corpusPrompt(PRODUCT)).not.toContain("<consignes>");
  });

  it("refuse un corpus qui ne respecte pas le nombre ou les types demandés", () => {
    const result = validateCorpus(FAKE_CORPUS, GUIDED);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toContain("2 micro-tests : il en faut exactement 3.");
    expect(result.errors).toContain(
      "Micro-test 1, question 3 : type TEXT non autorisé (seulement RATING, YESNO).",
    );
  });

  it("generateCorpus passe les réglages au modèle et les vérifie", async () => {
    const { provider, requests } = scripted(
      ok(FAKE_CORPUS),
      ok(fakeCorpus(corpusPrompt(PRODUCT, [], GUIDED))),
    );
    const draft = await generateCorpus({
      provider,
      model: "claude-haiku-5-5",
      product: PRODUCT,
      guidance: GUIDED,
      onUsage: vi.fn(),
    });
    // Le corpus par défaut ne convient pas : seconde tentative avec les erreurs.
    expect(requests).toHaveLength(2);
    expect(requests[0]?.system).toContain("Prévois exactement 3 micro-tests.");
    expect(requests[1]?.prompt).toContain("il en faut exactement 3");
    expect(draft.microTests).toHaveLength(3);
  });

  it("le fournisseur simulé respecte les réglages et cite les consignes", async () => {
    const draft = await generateCorpus({
      provider: new FakeProvider(),
      model: "fake",
      product: PRODUCT,
      guidance: GUIDED,
      onUsage: vi.fn(),
    });
    expect(draft.microTests).toHaveLength(3);
    const types = draft.microTests.flatMap((mt) => mt.questions.map((q) => q.type));
    expect(new Set(types)).toEqual(new Set(["RATING", "YESNO"]));
    expect(draft.microTests[0]?.microTest.instructions).toContain("réservation d'un trajet");
    expect(draft.microTests[0]?.microTest.estimatedMinutes).toBe(8);
    // Sans réglage : le corpus fixe habituel.
    expect(fakeCorpus(corpusPrompt(PRODUCT))).toBe(FAKE_CORPUS);
  });
});
