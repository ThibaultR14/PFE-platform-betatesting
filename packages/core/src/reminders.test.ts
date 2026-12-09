import { describe, expect, it } from "vitest";
import type { TesterState } from "./progress";
import {
  MAX_REMINDERS,
  REMINDABLE_TESTER_STATUS,
  isOpenAssignment,
  nextReminder,
  nextReminderAction,
  nextReminderStep,
  reminderGap,
  statusAfterAnswer,
  type ReminderAssignment,
  type ReminderCampaign,
} from "./reminders";
import { mayContact } from "./tester-status";

const HOUR_MS = 60 * 60 * 1000;
const sentAt = new Date("2026-12-01T10:00:00Z");
/** `h` heures après l'envoi du micro-test. */
const at = (h: number) => new Date(sentAt.getTime() + h * HOUR_MS);

const TESTER_STATUSES: TesterState[] = [
  "INVITED",
  "ACTIVE",
  "PAUSED",
  "INACTIVE",
  "UNREACHABLE",
  "OPTED_OUT",
];

/** Délais par défaut : relance 1 à 24 h, relance 2 à 72 h (écart de 48 h). */
function campaign(overrides: Partial<ReminderCampaign> = {}): ReminderCampaign {
  return {
    status: "ACTIVE",
    deadline: null,
    reminder1Hours: 24,
    reminder2Hours: 72,
    ...overrides,
  };
}

/** Micro-test envoyé à `sentAt`, sans réponse ni relance, testeur actif. */
function assignment(overrides: Partial<ReminderAssignment> = {}): ReminderAssignment {
  return {
    status: "SENT",
    sentAt,
    reminderCount: 0,
    lastReminderAt: null,
    lastAnswerAt: null,
    tester: { status: "ACTIVE" },
    ...overrides,
  };
}

/** Après la relance n°`count`, envoyée à l'heure `h`. */
const reminded = (count: number, h: number, overrides: Partial<ReminderAssignment> = {}) =>
  assignment({ reminderCount: count, lastReminderAt: at(h), ...overrides });

describe("nextReminderAction : testeur silencieux, délais par défaut", () => {
  it.each([
    [0, "none"],
    [23.9, "none"],
    [24, "reminder1"],
    [71, "reminder1"],
  ] as const)("sans relance, à J+%sh : %s", (h, expected) => {
    expect(nextReminderAction(assignment(), campaign(), at(h))).toBe(expected);
  });

  it.each([
    [24, "none"],
    [71.9, "none"],
    [72, "reminder2"],
    [200, "reminder2"],
  ] as const)("relance 1 partie à J+24h, à J+%sh : %s", (h, expected) => {
    expect(nextReminderAction(reminded(1, 24), campaign(), at(h))).toBe(expected);
  });

  it.each([
    [72, "none"],
    [119.9, "none"],
    [120, "markInactive"],
    [500, "markInactive"],
  ] as const)("relance 2 partie à J+72h, à J+%sh : %s", (h, expected) => {
    expect(nextReminderAction(reminded(2, 72), campaign(), at(h))).toBe(expected);
  });

  it("suit J+1, J+3, puis inactif à J+5", () => {
    expect([
      nextReminderAction(assignment(), campaign(), at(24)),
      nextReminderAction(reminded(1, 24), campaign(), at(72)),
      nextReminderAction(reminded(2, 72), campaign(), at(120)),
    ]).toEqual(["reminder1", "reminder2", "markInactive"]);
  });

  it("vaut aussi pour un micro-test commencé (IN_PROGRESS)", () => {
    expect(nextReminderAction(assignment({ status: "IN_PROGRESS" }), campaign(), at(24))).toBe(
      "reminder1",
    );
  });
});

describe("nextReminderAction : délais personnalisés", () => {
  const custom = campaign({ reminder1Hours: 2, reminder2Hours: 5 });

  it("relance 1 au bout de reminder1Hours", () => {
    expect(nextReminderAction(assignment(), custom, at(1.9))).toBe("none");
    expect(nextReminderAction(assignment(), custom, at(2))).toBe("reminder1");
  });

  it("relance 2 au bout de reminder2Hours", () => {
    expect(nextReminderAction(reminded(1, 2), custom, at(4.9))).toBe("none");
    expect(nextReminderAction(reminded(1, 2), custom, at(5))).toBe("reminder2");
  });

  it("inactif un écart (reminder2Hours − reminder1Hours) après la relance 2", () => {
    expect(reminderGap(custom)).toBe(3);
    expect(nextReminderAction(reminded(2, 5), custom, at(7.9))).toBe("none");
    expect(nextReminderAction(reminded(2, 5), custom, at(8))).toBe("markInactive");
  });

  it("garde un écart d'au moins une heure si les réglages sont incohérents", () => {
    const broken = campaign({ reminder1Hours: 10, reminder2Hours: 10 });
    expect(reminderGap(broken)).toBe(1);
    expect(nextReminderAction(reminded(1, 10), broken, at(10.5))).toBe("none");
    expect(nextReminderAction(reminded(1, 10), broken, at(11))).toBe("reminder2");
  });
});

describe("nextReminderAction : espacement des étapes", () => {
  it("relance 1 en retard (pause, panne) : la relance 2 attend l'écart complet", () => {
    // Relance 1 partie à J+100h : la relance 2 ne part pas à J+100h et une minute.
    expect(nextReminderAction(reminded(1, 100), campaign(), at(101))).toBe("none");
    expect(nextReminderAction(reminded(1, 100), campaign(), at(147.9))).toBe("none");
    expect(nextReminderAction(reminded(1, 100), campaign(), at(148))).toBe("reminder2");
  });

  it("relance 2 en retard : le passage en inactif attend l'écart complet", () => {
    expect(nextReminderAction(reminded(2, 130), campaign(), at(177.9))).toBe("none");
    expect(nextReminderAction(reminded(2, 130), campaign(), at(178))).toBe("markInactive");
  });

  it("relance 1 manuelle tôt : la relance 2 garde son délai depuis l'envoi", () => {
    expect(nextReminderAction(reminded(1, 1), campaign(), at(71.9))).toBe("none");
    expect(nextReminderAction(reminded(1, 1), campaign(), at(72))).toBe("reminder2");
  });

  it("relance 2 manuelle : l'inactivité garde son délai depuis l'envoi", () => {
    expect(nextReminderAction(reminded(2, 30), campaign(), at(119.9))).toBe("none");
    expect(nextReminderAction(reminded(2, 30), campaign(), at(120))).toBe("markInactive");
  });

  it("compteur remis à zéro par une reprise : la relance 1 part dès que son délai est passé", () => {
    // Reprise à J+200h, après deux relances : le cycle repart.
    const resumed = reminded(0, 72);
    expect(nextReminderAction(resumed, campaign(), at(200))).toBe("reminder1");
  });

  it("relance d'un compteur remis à zéro sans date de relance : prend l'envoi comme repère", () => {
    expect(nextReminderAction(assignment({ reminderCount: 1 }), campaign(), at(72))).toBe(
      "reminder2",
    );
  });
});

describe("nextReminderAction : réponses récentes", () => {
  it("ne relance pas un testeur qui vient de répondre", () => {
    const answering = assignment({ status: "IN_PROGRESS", lastAnswerAt: at(23) });
    expect(nextReminderAction(answering, campaign(), at(24))).toBe("none");
    expect(nextReminderAction(answering, campaign(), at(46.9))).toBe("none");
    expect(nextReminderAction(answering, campaign(), at(47))).toBe("reminder1");
  });

  it("repousse la relance 2 d'un écart après la dernière réponse", () => {
    const answering = reminded(1, 24, { status: "IN_PROGRESS", lastAnswerAt: at(70) });
    expect(nextReminderAction(answering, campaign(), at(72))).toBe("none");
    expect(nextReminderAction(answering, campaign(), at(118))).toBe("reminder2");
  });

  it("ne remet pas inactif un testeur qui recommence à répondre", () => {
    // Inactif, il a répondu à J+150h (et redevenu actif) : il a encore un écart de silence.
    const back = reminded(2, 72, { status: "IN_PROGRESS", lastAnswerAt: at(150) });
    expect(nextReminderAction(back, campaign(), at(151))).toBe("none");
    expect(nextReminderAction(back, campaign(), at(197.9))).toBe("none");
    expect(nextReminderAction(back, campaign(), at(198))).toBe("markInactive");
  });

  it("une réponse ancienne ne change rien", () => {
    const old = assignment({ status: "IN_PROGRESS", lastAnswerAt: at(0.1) });
    expect(nextReminderAction(old, campaign(), at(24.1))).toBe("reminder1");
  });
});

describe("nextReminderAction : rien à faire", () => {
  it.each(["SCHEDULED", "COMPLETED", "SKIPPED"])("assignment %s", (status) => {
    for (const count of [0, 1, 2]) {
      const a = reminded(count, 24, { status });
      expect(nextReminderAction(a, campaign(), at(1000))).toBe("none");
    }
  });

  it("micro-test sans date d'envoi", () => {
    expect(nextReminderAction(assignment({ sentAt: null }), campaign(), at(1000))).toBe("none");
  });

  it.each(TESTER_STATUSES.filter((s) => s !== "ACTIVE"))("testeur %s", (status) => {
    for (const count of [0, 1, 2]) {
      const a = reminded(count, 24, { tester: { status } });
      expect(nextReminderAction(a, campaign(), at(1000))).toBe("none");
    }
  });

  it("REMINDABLE_TESTER_STATUS est le seul statut que mayContact laisse relancer", () => {
    expect(TESTER_STATUSES.filter((s) => mayContact(s, "REMINDER"))).toEqual([
      REMINDABLE_TESTER_STATUS,
    ]);
  });

  it('suit mayContact(status, "REMINDER") pour le testeur', () => {
    for (const status of TESTER_STATUSES) {
      const action = nextReminderAction(assignment({ tester: { status } }), campaign(), at(24));
      expect(action !== "none").toBe(mayContact(status, "REMINDER"));
    }
  });

  it.each(["DRAFT", "PAUSED", "DONE"])("campagne %s", (status) => {
    for (const count of [0, 1, 2]) {
      const a = reminded(count, 24);
      expect(nextReminderAction(a, campaign({ status }), at(1000))).toBe("none");
    }
  });

  it("date limite passée", () => {
    const ended = campaign({ deadline: at(24) });
    expect(nextReminderAction(assignment(), ended, at(23.9))).toBe("none");
    expect(nextReminderAction(assignment(), ended, at(24))).toBe("none");
    expect(nextReminderAction(reminded(2, 72), ended, at(500))).toBe("none");
  });

  it("date limite à venir : les relances partent", () => {
    expect(nextReminderAction(assignment(), campaign({ deadline: at(48) }), at(24))).toBe(
      "reminder1",
    );
  });
});

describe("nextReminder (relance manuelle, revérification de la tâche)", () => {
  const now = at(1);

  it("donne la relance qui suit, sans attendre les délais", () => {
    expect(nextReminder(assignment(), campaign(), now)).toEqual({ ok: true, reminderNumber: 1 });
    expect(nextReminder(reminded(1, 0.5), campaign(), now)).toEqual({
      ok: true,
      reminderNumber: 2,
    });
  });

  it("refuse après les deux relances", () => {
    expect(MAX_REMINDERS).toBe(2);
    expect(nextReminder(reminded(2, 0.5), campaign(), now)).toEqual({
      ok: false,
      reason: "maxReached",
    });
  });

  it.each(["SCHEDULED", "COMPLETED", "SKIPPED"])("refuse un assignment %s", (status) => {
    expect(nextReminder(assignment({ status }), campaign(), now)).toEqual({
      ok: false,
      reason: "notOpen",
    });
  });

  it("refuse un micro-test sans date d'envoi", () => {
    expect(nextReminder(assignment({ sentAt: null }), campaign(), now)).toEqual({
      ok: false,
      reason: "notOpen",
    });
  });

  it.each(TESTER_STATUSES.filter((s) => s !== "ACTIVE"))("refuse un testeur %s", (status) => {
    expect(nextReminder(assignment({ tester: { status } }), campaign(), now)).toEqual({
      ok: false,
      reason: "testerUnavailable",
    });
  });

  it.each(["DRAFT", "PAUSED", "DONE"])("refuse une campagne %s", (status) => {
    expect(nextReminder(assignment(), campaign({ status }), now)).toEqual({
      ok: false,
      reason: "campaignClosed",
    });
  });

  it("refuse après la date limite", () => {
    expect(nextReminder(assignment(), campaign({ deadline: now }), now)).toEqual({
      ok: false,
      reason: "campaignClosed",
    });
  });
});

describe("statusAfterAnswer", () => {
  it("réactive un testeur inactif, ne change pas les autres", () => {
    expect(statusAfterAnswer("INACTIVE")).toBe("ACTIVE");
    for (const status of TESTER_STATUSES.filter((s) => s !== "INACTIVE")) {
      expect(statusAfterAnswer(status)).toBe(status);
    }
  });
});

describe("isOpenAssignment", () => {
  it("vrai pour un micro-test envoyé et pas fini", () => {
    expect(
      ["SCHEDULED", "SENT", "IN_PROGRESS", "COMPLETED", "SKIPPED"].map(isOpenAssignment),
    ).toEqual([false, true, true, false, false]);
  });
});

describe("nextReminderStep", () => {
  it("donne l'échéance de chaque étape, sans regarder les statuts", () => {
    const paused = { status: "PAUSED" };
    expect(nextReminderStep(assignment({ tester: paused }), campaign())).toEqual({
      action: "reminder1",
      dueAt: at(24),
    });
    expect(nextReminderStep(reminded(1, 24), campaign())).toEqual({
      action: "reminder2",
      dueAt: at(72),
    });
    expect(nextReminderStep(reminded(2, 72), campaign())).toEqual({
      action: "markInactive",
      dueAt: at(120),
    });
  });

  it("annonce l'inactivité un écart après une relance 2 tardive", () => {
    expect(nextReminderStep(reminded(2, 150), campaign())?.dueAt).toEqual(at(198));
  });

  it("null sans date d'envoi", () => {
    expect(nextReminderStep(assignment({ sentAt: null }), campaign())).toBeNull();
  });
});
