import { DEFAULT_GUIDANCE } from "@microbeta/core";
import { describe, expect, it, vi } from "vitest";
import { FakeProvider } from "./fake";
import { generateMicroTest, microTestPrompt, microTestSystemPrompt } from "./microtest";

const PRODUCT = { name: "Covoit", description: "Une appli de covoiturage.", url: null };

describe("microTestSystemPrompt", () => {
  it("demande exactement un micro-test, qui ne répète pas le plan existant", () => {
    const system = microTestSystemPrompt(DEFAULT_GUIDANCE);
    expect(system).toContain("Prévois exactement 1 micro-test.");
    expect(system).toContain("ne répète pas ce que ces micro-tests couvrent déjà");
  });
});

describe("microTestPrompt", () => {
  it("liste les micro-tests existants et reprend la demande comme consignes", () => {
    const prompt = microTestPrompt(PRODUCT, ["Inscription", "Publier <un> trajet"], [], {
      ...DEFAULT_GUIDANCE,
      notes: "Le paiement d'une réservation.",
    });
    expect(prompt.startsWith("Prépare un micro-test de plus")).toBe(true);
    expect(prompt).toContain("<nombre_de_micro_tests>1</nombre_de_micro_tests>");
    expect(prompt).toContain("<consignes>\nLe paiement d'une réservation.\n</consignes>");
    expect(prompt).toContain(
      "<micro_tests_existants>\n- Inscription\n- Publier un trajet\n</micro_tests_existants>",
    );
    expect(microTestPrompt(PRODUCT, [])).toContain("(aucun)");
  });
});

describe("generateMicroTest", () => {
  it("avec le fournisseur simulé : un micro-test qui cite la demande", async () => {
    const onUsage = vi.fn();
    const draft = await generateMicroTest({
      provider: new FakeProvider(),
      model: "fake",
      product: PRODUCT,
      existingTitles: ["Inscription"],
      guidance: { ...DEFAULT_GUIDANCE, notes: "Le paiement.", questionTypes: ["RATING"] },
      onUsage,
    });
    expect(draft.microTest.instructions).toContain("Le paiement.");
    expect(draft.questions.map((q) => q.type)).toEqual(["RATING", "RATING", "RATING"]);
    expect(onUsage).toHaveBeenCalledTimes(1);
  });
});
