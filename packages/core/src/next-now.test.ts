import { describe, expect, it } from "vitest";
import {
  nextNowDecision,
  type NextNowAssignment,
  type NextNowInput,
  type NextNowMicroTest,
} from "./next-now";

const at = (iso: string) => new Date(iso);
const now = at("2026-12-07T10:00:00Z");

const microTest = (
  id: string,
  position: number,
  patch: Partial<NextNowMicroTest> = {},
): NextNowMicroTest => ({
  id,
  position,
  archivedAt: null,
  title: `Micro-test ${position}`,
  questionCount: 4,
  ...patch,
});

const assignment = (
  id: string,
  microTestId: string,
  status: NextNowAssignment["status"],
  scheduledAt = at("2026-12-09T10:00:00Z"),
): NextNowAssignment => ({ id, microTestId, status, scheduledAt, currentQuestionIdx: 0 });

/** Testeur actif, micro-test 1 terminé, micro-test 2 planifié dans deux jours. */
function input(patch: Partial<NextNowInput<NextNowMicroTest>> = {}) {
  return {
    tester: { status: "ACTIVE", consentAt: at("2026-12-01T10:00:00Z") },
    campaign: { status: "ACTIVE", deadline: at("2026-12-24T23:00:00Z") },
    microTests: [microTest("mt1", 1), microTest("mt2", 2), microTest("mt3", 3)],
    assignments: [
      assignment("a1", "mt1", "COMPLETED", at("2026-12-01T10:00:00Z")),
      assignment("a2", "mt2", "SCHEDULED"),
    ],
    ...patch,
  };
}

describe("nextNowDecision", () => {
  it("micro-test suivant planifié plus tard : à envoyer maintenant", () => {
    expect(nextNowDecision(input(), now)).toEqual({ kind: "send", assignmentId: "a2" });
  });

  it("déjà arrivé à échéance : à envoyer aussi (le tick ne l'a pas encore pris)", () => {
    const assignments = [assignment("a2", "mt2", "SCHEDULED", at("2026-12-07T09:00:00Z"))];
    expect(nextNowDecision(input({ assignments }), now)).toEqual({
      kind: "send",
      assignmentId: "a2",
    });
  });

  it("plusieurs planifiés : le plus ancien", () => {
    const assignments = [
      assignment("a3", "mt3", "SCHEDULED", at("2026-12-10T10:00:00Z")),
      assignment("a2", "mt2", "SCHEDULED", at("2026-12-09T10:00:00Z")),
    ];
    expect(nextNowDecision(input({ assignments }), now)).toMatchObject({ assignmentId: "a2" });
  });

  it("ignore un planifié dont le micro-test est archivé ou sans question", () => {
    const microTests = [
      microTest("mt1", 1, { archivedAt: at("2026-12-05T00:00:00Z") }),
      microTest("mt2", 2, { questionCount: 0 }),
      microTest("mt3", 3),
    ];
    const assignments = [
      assignment("a1", "mt1", "SCHEDULED", at("2026-12-08T10:00:00Z")),
      assignment("a2", "mt2", "SCHEDULED", at("2026-12-08T11:00:00Z")),
      assignment("a3", "mt3", "SCHEDULED", at("2026-12-09T10:00:00Z")),
    ];
    expect(nextNowDecision(input({ microTests, assignments }), now)).toMatchObject({
      assignmentId: "a3",
    });
  });

  it.each(["PAUSED", "INACTIVE", "UNREACHABLE", "OPTED_OUT", "INVITED"])(
    "testeur %s : rien ne part",
    (status) => {
      const tester = { status, consentAt: at("2026-12-01T10:00:00Z") };
      expect(nextNowDecision(input({ tester }), now)).toEqual({ kind: "testerState" });
    },
  );

  it("testeur sans accord : rien ne part", () => {
    const tester = { status: "ACTIVE", consentAt: null };
    expect(nextNowDecision(input({ tester }), now)).toEqual({ kind: "testerState" });
  });

  it("campagne en pause", () => {
    const campaign = { status: "PAUSED", deadline: null };
    expect(nextNowDecision(input({ campaign }), now)).toEqual({ kind: "campaignPaused" });
  });

  it.each([
    ["terminée", { status: "DONE", deadline: null }],
    ["après sa date limite", { status: "ACTIVE", deadline: at("2026-12-07T09:59:59Z") }],
  ])("campagne %s", (_case, campaign) => {
    expect(nextNowDecision(input({ campaign }), now)).toEqual({ kind: "campaignOver" });
  });

  it("micro-test en cours : à finir d'abord, avec son rang de question", () => {
    const assignments = [
      assignment("a1", "mt1", "COMPLETED"),
      { ...assignment("a2", "mt2", "IN_PROGRESS"), currentQuestionIdx: 2 },
    ];
    const decision = nextNowDecision(input({ assignments }), now);
    expect(decision).toMatchObject({ kind: "inProgress", questionIndex: 2 });
    expect(decision.kind === "inProgress" && decision.microTest?.id).toBe("mt2");
  });

  it("micro-test envoyé, pas encore commencé : à finir d'abord aussi", () => {
    const assignments = [assignment("a2", "mt2", "SENT")];
    expect(nextNowDecision(input({ assignments }), now)).toMatchObject({ kind: "inProgress" });
  });

  it("tout est terminé", () => {
    const microTests = [microTest("mt1", 1), microTest("mt2", 2)];
    const assignments = [assignment("a1", "mt1", "COMPLETED"), assignment("a2", "mt2", "SKIPPED")];
    expect(nextNowDecision(input({ microTests, assignments }), now)).toEqual({ kind: "allDone" });
  });

  it("il en reste, mais aucun n'est planifié (ajouté après coup) : pas prêt", () => {
    const microTests = [microTest("mt1", 1), microTest("mt2", 2)];
    const assignments = [assignment("a1", "mt1", "COMPLETED")];
    expect(nextNowDecision(input({ microTests, assignments }), now)).toEqual({
      kind: "notReady",
    });
  });
});
