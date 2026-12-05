import { describe, expect, it } from "vitest";
import { ASSIGNMENT_STATUSES, CAMPAIGN_STATUSES, TESTER_STATUSES, statusDisplay } from "./status";

describe("statusDisplay", () => {
  it.each([
    ["INVITED", "Invité", "info"],
    ["ACTIVE", "Actif", "success"],
    ["PAUSED", "En pause", "warning"],
    ["INACTIVE", "Inactif", "danger"],
    ["UNREACHABLE", "Injoignable", "danger"],
    ["OPTED_OUT", "Désinscrit", "neutral"],
  ] as const)("testeur %s → « %s » (%s)", (status, label, tone) => {
    expect(statusDisplay({ kind: "tester", status })).toMatchObject({ label, tone });
  });

  it.each([
    ["SCHEDULED", "Planifié", "neutral"],
    ["SENT", "Envoyé", "info"],
    ["IN_PROGRESS", "En cours", "info"],
    ["COMPLETED", "Terminé", "success"],
    ["SKIPPED", "Ignoré", "neutral"],
  ] as const)("assignment %s → « %s » (%s)", (status, label, tone) => {
    expect(statusDisplay({ kind: "assignment", status })).toMatchObject({ label, tone });
  });

  it.each([
    ["DRAFT", "Brouillon", "neutral"],
    ["ACTIVE", "En cours", "success"],
    ["PAUSED", "En pause", "warning"],
    ["DONE", "Terminée", "neutral"],
  ] as const)("campagne %s → « %s » (%s)", (status, label, tone) => {
    expect(statusDisplay({ kind: "campaign", status })).toMatchObject({ label, tone });
  });

  it("« En retard » : ton alerte, avec icône", () => {
    expect(statusDisplay({ kind: "late" })).toEqual({
      label: "En retard",
      tone: "warning",
      icon: "alarm",
    });
  });

  it("couvre les 6 statuts testeur, les 5 statuts assignment et les 4 statuts campagne", () => {
    expect(TESTER_STATUSES).toHaveLength(6);
    expect(ASSIGNMENT_STATUSES).toHaveLength(5);
    expect(CAMPAIGN_STATUSES).toHaveLength(4);
  });

  it.each([
    ["tester", TESTER_STATUSES.map((status) => statusDisplay({ kind: "tester", status }))],
    [
      "assignment",
      ASSIGNMENT_STATUSES.map((status) => statusDisplay({ kind: "assignment", status })),
    ],
    ["campaign", CAMPAIGN_STATUSES.map((status) => statusDisplay({ kind: "campaign", status }))],
  ])("%s : libellés et icônes tous différents (pas la couleur seule)", (_kind, all) => {
    expect(new Set(all.map((d) => d.label)).size).toBe(all.length);
    expect(new Set(all.map((d) => d.icon)).size).toBe(all.length);
  });
});
