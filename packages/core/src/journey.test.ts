import { describe, expect, it } from "vitest";
import { microTestStep, testerJourney, type JourneyAssignment } from "./journey";

const at = (iso: string) => new Date(iso);

const microTests = [
  { id: "mt1", position: 1, archivedAt: null, title: "Premier" },
  { id: "mt2", position: 2, archivedAt: null, title: "Deuxième" },
  { id: "mt3", position: 3, archivedAt: null, title: "Troisième" },
  { id: "old", position: 0, archivedAt: at("2026-11-01T00:00:00Z"), title: "Archivé" },
];

const assignment = (
  microTestId: string,
  status: JourneyAssignment["status"],
  patch: Partial<JourneyAssignment> = {},
): JourneyAssignment => ({
  microTestId,
  status,
  scheduledAt: at("2026-12-01T10:00:00Z"),
  currentQuestionIdx: 0,
  ...patch,
});

describe("testerJourney", () => {
  it("juste après l'accord : rien de terminé, le premier micro-test planifié", () => {
    const journey = testerJourney(microTests, [assignment("mt1", "SCHEDULED")], null);
    expect(journey).toEqual({
      total: 3,
      completed: 0,
      remaining: 3,
      current: null,
      nextAt: at("2026-12-01T10:00:00Z"),
    });
  });

  it("micro-test en cours : son rang de question, pas de suivant planifié", () => {
    const journey = testerJourney(
      microTests,
      [assignment("mt1", "COMPLETED"), assignment("mt2", "IN_PROGRESS", { currentQuestionIdx: 2 })],
      null,
    );
    expect(journey.completed).toBe(1);
    expect(journey.remaining).toBe(2);
    expect(journey.current).toEqual({ microTest: microTests[1], questionIndex: 2 });
    expect(journey.nextAt).toBeNull();
  });

  it("micro-test envoyé sans réponse : en cours, à la première question", () => {
    const journey = testerJourney(microTests, [assignment("mt1", "SENT")], null);
    expect(journey.current).toEqual({ microTest: microTests[0], questionIndex: 0 });
  });

  it("ignore les micro-tests archivés dans les comptes", () => {
    const journey = testerJourney(
      microTests,
      [assignment("old", "COMPLETED"), assignment("mt1", "COMPLETED")],
      null,
    );
    expect(journey.total).toBe(3);
    expect(journey.completed).toBe(1);
    expect(journey.remaining).toBe(2);
  });

  it("montre un micro-test archivé après son envoi s'il est encore en cours", () => {
    const journey = testerJourney(microTests, [assignment("old", "IN_PROGRESS")], null);
    expect(journey.current?.microTest.id).toBe("old");
  });

  it("ne compte pas un micro-test passé comme restant", () => {
    const journey = testerJourney(
      microTests,
      [assignment("mt1", "SKIPPED"), assignment("mt2", "COMPLETED")],
      null,
    );
    expect(journey.completed).toBe(1);
    expect(journey.remaining).toBe(1);
  });

  it("tout terminé : rien de restant ni de prévu", () => {
    const journey = testerJourney(
      microTests,
      ["mt1", "mt2", "mt3"].map((id) => assignment(id, "COMPLETED")),
      null,
    );
    expect(journey).toMatchObject({ completed: 3, remaining: 0, current: null, nextAt: null });
  });

  it("pas de prochain envoi s'il tombe après la date limite", () => {
    const assignments = [assignment("mt1", "COMPLETED"), assignment("mt2", "SCHEDULED")];
    expect(testerJourney(microTests, assignments, at("2026-12-01T10:00:00Z")).nextAt).toBeNull();
    expect(testerJourney(microTests, assignments, at("2026-12-02T00:00:00Z")).nextAt).toEqual(
      at("2026-12-01T10:00:00Z"),
    );
  });

  it("ignore un assignment planifié dont le micro-test a été archivé", () => {
    const journey = testerJourney(microTests, [assignment("old", "SCHEDULED")], null);
    expect(journey.nextAt).toBeNull();
  });

  it("campagne sans micro-test actif", () => {
    expect(testerJourney([], [], null)).toEqual({
      total: 0,
      completed: 0,
      remaining: 0,
      current: null,
      nextAt: null,
    });
  });
});

describe("microTestStep", () => {
  it("rang parmi les micro-tests actifs, dans l'ordre, et leur nombre", () => {
    expect(microTestStep(microTests, "mt1")).toEqual({ number: 1, total: 3 });
    expect(microTestStep(microTests, "mt3")).toEqual({ number: 3, total: 3 });
  });

  it("ne dépend pas de l'ordre reçu", () => {
    expect(microTestStep([...microTests].reverse(), "mt2")).toEqual({ number: 2, total: 3 });
  });

  it("un micro-test archivé n'a pas de rang et ne compte pas", () => {
    expect(microTestStep(microTests, "old")).toBeNull();
  });

  it("un micro-test inconnu n'a pas de rang", () => {
    expect(microTestStep(microTests, "absent")).toBeNull();
  });

  it("même total que testerJourney", () => {
    expect(microTestStep(microTests, "mt2")?.total).toBe(testerJourney(microTests, [], null).total);
  });
});
