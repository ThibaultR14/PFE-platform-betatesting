import { describe, expect, it } from "vitest";
import { ASSIGNMENT_STATUSES, TESTER_STATUSES, statusDisplay } from "./status";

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

  it("couvre les 6 statuts testeur et les 5 statuts assignment", () => {
    expect(TESTER_STATUSES).toHaveLength(6);
    expect(ASSIGNMENT_STATUSES).toHaveLength(5);
  });

  it("donne une icône différente à chaque statut d'un même ton (pas la couleur seule)", () => {
    const all = [
      ...TESTER_STATUSES.map((status) => statusDisplay({ kind: "tester", status })),
      ...ASSIGNMENT_STATUSES.map((status) => statusDisplay({ kind: "assignment", status })),
    ];
    const labels = new Set(all.map((d) => d.label));
    expect(labels.size).toBe(all.length);
    for (const tone of new Set(all.map((d) => d.tone))) {
      const icons = all.filter((d) => d.tone === tone).map((d) => d.icon);
      expect(new Set(icons).size).toBe(icons.length);
    }
  });
});
