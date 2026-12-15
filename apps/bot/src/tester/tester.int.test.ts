import { createPrismaClient, type CampaignStatus, type TesterStatus } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import type { DmSender } from "../messaging";
import { schedulerTick } from "../microtest/scheduler-tick";
import { sendMicroTest } from "../microtest/send-microtest";
import { sendNextNow } from "./next-now";
import { loadTesterOverview, ongoingCampaigns } from "./overview";
import { changeTesterStatus } from "./status";
import { noEmail } from "../fake-email";
import { discordTester } from "../fake-tester";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const now = new Date("2026-12-07T10:00:00Z");
const HOUR_MS = 60 * 60 * 1000;
const deadline = new Date("2026-12-24T23:00:00Z");
const ownerIds: string[] = [];

const randomDigits = () => `${Date.now()}${Math.random()}`.replace(/\D/g, "").slice(0, 18);

/**
 * Une campagne de deux micro-tests (et un archivé) et un testeur qui a donné son accord :
 * micro-test n°1 terminé, n°2 planifié et arrivé à échéance une heure avant `now`.
 */
async function fixture(
  options: {
    discordUserId?: string;
    testerStatus?: TesterStatus;
    consent?: boolean;
    campaignStatus?: CampaignStatus;
    campaignName?: string;
  } = {},
) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const owner = await prisma.user.create({ data: { discordId: `owner-${suffix}`, name: "Léa" } });
  ownerIds.push(owner.id);
  const campaign = await prisma.campaign.create({
    data: {
      ownerId: owner.id,
      name: options.campaignName ?? "Appli de covoiturage",
      productDescription: "Covoiturage entre étudiants",
      productUrl: "https://covoit.example",
      inviteCode: `TEST-${suffix}`,
      status: options.campaignStatus ?? "ACTIVE",
      deadline,
      cadenceHours: 48,
    },
  });
  const [first, second] = await Promise.all(
    [1, 2].map((position) =>
      prisma.microTest.create({
        data: {
          campaignId: campaign.id,
          position,
          title: `Micro-test ${position}`,
          estimatedMinutes: 5,
          questions: {
            create: [
              { position: 0, type: "RATING", prompt: "Est-ce facile ?" },
              { position: 1, type: "TEXT", prompt: "Qu'est-ce qui t'a bloqué ?" },
              { position: 2, type: "TEXT", prompt: "Ancienne question", archivedAt: now },
            ],
          },
        },
      }),
    ),
  );
  await prisma.microTest.create({
    data: { campaignId: campaign.id, position: 0, title: "Archivé", archivedAt: now },
  });
  if (!first || !second) throw new Error("micro-tests manquants");

  const tester = discordTester(
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: options.discordUserId ?? randomDigits(),
        displayName: "Alice",
        source: "INVITE_LINK",
        status: options.testerStatus ?? "ACTIVE",
        consentAt: options.consent === false ? null : new Date(now.getTime() - 72 * HOUR_MS),
      },
    }),
  );
  await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: first.id,
      status: "COMPLETED",
      scheduledAt: new Date(now.getTime() - 72 * HOUR_MS),
      sentAt: new Date(now.getTime() - 72 * HOUR_MS),
      completedAt: new Date(now.getTime() - 49 * HOUR_MS),
      currentQuestionIdx: 2,
    },
  });
  const pending = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: second.id,
      scheduledAt: new Date(now.getTime() - HOUR_MS),
    },
  });
  return { campaign, tester, pending };
}

/** Faux pg-boss : retient les `send-microtest` placés. */
function fakeJobs() {
  const placed: string[] = [];
  const jobs: JobSender = {
    async send(name, data) {
      if (name === "send-microtest") placed.push((data as { assignmentId: string }).assignmentId);
      return `job-${placed.length}`;
    },
  };
  return { jobs, placed };
}

const statusOf = async (testerId: string) =>
  (await prisma.tester.findUniqueOrThrow({ where: { id: testerId } })).status;

afterEach(async () => {
  // Supprimer le porteur supprime ses campagnes, testeurs, assignments et journaux d'envoi.
  await prisma.user.deleteMany({ where: { id: { in: ownerIds.splice(0) } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("changeTesterStatus", () => {
  it("pause puis reprise : le statut change, et rejouer ne change rien", async () => {
    const { tester } = await fixture();
    const me = tester.discordUserId;

    expect(await changeTesterStatus(prisma, tester.id, me, "pause")).toEqual({
      status: "changed",
      testerStatus: "PAUSED",
      campaignName: "Appli de covoiturage",
      ownerName: "Léa",
    });
    expect(await statusOf(tester.id)).toBe("PAUSED");
    expect(await changeTesterStatus(prisma, tester.id, me, "pause")).toMatchObject({
      status: "unchanged",
      testerStatus: "PAUSED",
    });

    expect(await changeTesterStatus(prisma, tester.id, me, "resume")).toMatchObject({
      status: "changed",
      testerStatus: "ACTIVE",
    });
    expect(await statusOf(tester.id)).toBe("ACTIVE");
  });

  it("deux clics simultanés sur Pause : un seul changement", async () => {
    const { tester } = await fixture();
    const results = await Promise.all(
      [1, 2].map(() => changeTesterStatus(prisma, tester.id, tester.discordUserId, "pause")),
    );
    expect(results.map((r) => r.status).sort()).toEqual(["changed", "unchanged"]);
    expect(await statusOf(tester.id)).toBe("PAUSED");
  });

  it("autre compte Discord : refusé, rien ne change", async () => {
    const { tester } = await fixture();
    expect(await changeTesterStatus(prisma, tester.id, "999", "stop")).toEqual({
      status: "notYou",
    });
    expect(await statusOf(tester.id)).toBe("ACTIVE");
  });

  it("testeur supprimé : inconnu", async () => {
    expect(await changeTesterStatus(prisma, "inconnu", "999", "pause")).toEqual({
      status: "unknownTester",
    });
  });

  it.each(["INACTIVE", "UNREACHABLE"] as const)(
    "testeur %s : pas de pause",
    async (testerStatus) => {
      const { tester } = await fixture({ testerStatus });
      expect(
        await changeTesterStatus(prisma, tester.id, tester.discordUserId, "pause"),
      ).toMatchObject({ status: "notAllowed", testerStatus });
      expect(await statusOf(tester.id)).toBe(testerStatus);
    },
  );

  it("testeur INACTIVE : la reprise le réactive (#26)", async () => {
    const { tester } = await fixture({ testerStatus: "INACTIVE" });
    expect(
      await changeTesterStatus(prisma, tester.id, tester.discordUserId, "resume"),
    ).toMatchObject({ status: "changed", testerStatus: "ACTIVE" });
    expect(await statusOf(tester.id)).toBe("ACTIVE");
  });

  it("testeur UNREACHABLE : la reprise le réactive, messages privés rouverts (#30)", async () => {
    const { tester } = await fixture({ testerStatus: "UNREACHABLE" });
    expect(
      await changeTesterStatus(prisma, tester.id, tester.discordUserId, "resume"),
    ).toMatchObject({ status: "changed", testerStatus: "ACTIVE" });
    expect(await statusOf(tester.id)).toBe("ACTIVE");
  });

  it("stop : désinscrit, définitif", async () => {
    const { tester } = await fixture({ testerStatus: "PAUSED" });
    const me = tester.discordUserId;

    expect(await changeTesterStatus(prisma, tester.id, me, "stop")).toMatchObject({
      status: "changed",
      testerStatus: "OPTED_OUT",
    });
    expect(await changeTesterStatus(prisma, tester.id, me, "stop")).toMatchObject({
      status: "unchanged",
    });
    expect(await changeTesterStatus(prisma, tester.id, me, "resume")).toMatchObject({
      status: "notAllowed",
      testerStatus: "OPTED_OUT",
    });
    expect(await statusOf(tester.id)).toBe("OPTED_OUT");
  });
});

describe("envois après pause et stop", () => {
  it("après /stop, plus aucun micro-test ne part : ni placé par le tick, ni envoyé", async () => {
    const { tester, pending } = await fixture();
    await changeTesterStatus(prisma, tester.id, tester.discordUserId, "stop");

    const { jobs, placed } = fakeJobs();
    await schedulerTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);
    expect(placed).not.toContain(pending.id);

    // Une tâche placée avant le stop ne part pas non plus.
    const send = vi.fn<DmSender["send"]>(async () => {});
    const outcome = await sendMicroTest(
      { prisma, dm: { send }, jobs, webUrl: null, testerLinkSecret: null, email: noEmail },
      pending.id,
      now,
    );
    expect(outcome).toBe("notDue");
    expect(send).not.toHaveBeenCalled();
  });

  it("en pause, rien ne part ; à la reprise, le micro-test dû part au tick suivant", async () => {
    const { tester, pending } = await fixture();
    const me = tester.discordUserId;

    await changeTesterStatus(prisma, tester.id, me, "pause");
    const paused = fakeJobs();
    await schedulerTick({ prisma, jobs: paused.jobs, channels: ["DISCORD", "EMAIL"] }, now);
    expect(paused.placed).not.toContain(pending.id);

    await changeTesterStatus(prisma, tester.id, me, "resume");
    const resumed = fakeJobs();
    await schedulerTick({ prisma, jobs: resumed.jobs, channels: ["DISCORD", "EMAIL"] }, now);
    expect(resumed.placed).toContain(pending.id);
  });
});

describe("ongoingCampaigns", () => {
  it("garde les campagnes en cours avec accord, pas les désinscrites ni les terminées", async () => {
    const me = randomDigits();
    const active = await fixture({ discordUserId: me, campaignName: "Active" });
    const paused = await fixture({
      discordUserId: me,
      testerStatus: "PAUSED",
      campaignStatus: "PAUSED",
      campaignName: "En pause",
    });
    await fixture({ discordUserId: me, testerStatus: "OPTED_OUT", campaignName: "Quittée" });
    await fixture({
      discordUserId: me,
      testerStatus: "INVITED",
      consent: false,
      campaignName: "Sans accord",
    });
    await fixture({ discordUserId: me, campaignStatus: "DONE", campaignName: "Terminée" });
    await fixture({ campaignName: "Autre compte" });

    expect(await ongoingCampaigns(prisma, me)).toEqual([
      { testerId: paused.tester.id, status: "PAUSED", campaignName: "En pause", ownerName: "Léa" },
      { testerId: active.tester.id, status: "ACTIVE", campaignName: "Active", ownerName: "Léa" },
    ]);
  });

  it("aucune campagne : liste vide", async () => {
    expect(await ongoingCampaigns(prisma, randomDigits())).toEqual([]);
  });
});

describe("loadTesterOverview", () => {
  it("lit les vraies données de la campagne et la progression du testeur", async () => {
    const { tester, pending } = await fixture();
    const overview = await loadTesterOverview(prisma, tester.id);

    expect(overview).toMatchObject({
      testerId: tester.id,
      discordUserId: tester.discordUserId,
      status: "ACTIVE",
      campaign: {
        name: "Appli de covoiturage",
        status: "ACTIVE",
        productDescription: "Covoiturage entre étudiants",
        productUrl: "https://covoit.example",
        deadline,
        cadenceHours: 48,
        ownerName: "Léa",
      },
    });
    const byTitle = new Map(overview?.microTests.map((mt) => [mt.title, mt]));
    expect(byTitle.get("Micro-test 1")).toMatchObject({ questionCount: 2, estimatedMinutes: 5 });
    expect(byTitle.get("Archivé")?.archivedAt).not.toBeNull();
    expect(overview?.assignments).toContainEqual({
      microTestId: pending.microTestId,
      status: "SCHEDULED",
      scheduledAt: pending.scheduledAt,
      currentQuestionIdx: 0,
    });
  });

  it("testeur supprimé : null", async () => {
    expect(await loadTesterOverview(prisma, "inconnu")).toBeNull();
  });
});

describe("sendNextNow (/suivant)", () => {
  /** Le micro-test n°2 planifié dans 47 h : le délai entre deux micro-tests n'est pas passé. */
  async function waiting(options: Parameters<typeof fixture>[0] = {}) {
    const data = await fixture(options);
    await prisma.assignment.update({
      where: { id: data.pending.id },
      data: { scheduledAt: new Date(now.getTime() + 47 * HOUR_MS) },
    });
    return data;
  }
  const scheduledAt = async (id: string) =>
    (await prisma.assignment.findUniqueOrThrow({ where: { id } })).scheduledAt;

  it("avance le micro-test suivant à maintenant et place send-microtest, une seule fois", async () => {
    const { tester, pending } = await waiting();
    const { jobs, placed } = fakeJobs();
    const deps = { prisma, jobs };

    expect(await sendNextNow(deps, tester.id, tester.discordUserId, now)).toEqual({
      status: "decided",
      outcome: { kind: "sent" },
      testerStatus: "ACTIVE",
      campaignName: "Appli de covoiturage",
      ownerName: "Léa",
    });
    expect(await scheduledAt(pending.id)).toEqual(now);
    expect(placed).toEqual([pending.id]);

    // Le scheduler le prend aussi : la même clé, donc une seule tâche avec le vrai pg-boss.
    // (On ne compte que le sien : la base de test peut contenir d'autres micro-tests à envoyer.)
    await schedulerTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);
    expect(placed.filter((id) => id === pending.id)).toHaveLength(2);

    // Rejouer plus tard ne recule pas la date.
    const later = new Date(now.getTime() + 60_000);
    await sendNextNow(deps, tester.id, tester.discordUserId, later);
    expect(await scheduledAt(pending.id)).toEqual(now);
  });

  it("le micro-test part ensuite avec send-microtest (qui revérifie isDue)", async () => {
    const { tester, pending } = await waiting();
    const { jobs } = fakeJobs();
    await sendNextNow({ prisma, jobs }, tester.id, tester.discordUserId, now);
    const send = vi.fn<DmSender["send"]>(async () => {});
    await sendMicroTest(
      { prisma, dm: { send }, jobs, webUrl: null, testerLinkSecret: null, email: noEmail },
      pending.id,
      now,
    );
    expect(send).toHaveBeenCalledOnce();
    const sent = await prisma.assignment.findUniqueOrThrow({ where: { id: pending.id } });
    expect(sent.status).toBe("SENT");
  });

  it("micro-test en cours : rien n'est avancé ni placé", async () => {
    const { tester, pending } = await waiting();
    await prisma.assignment.update({
      where: { id: pending.id },
      data: { status: "IN_PROGRESS", sentAt: now, scheduledAt: now, currentQuestionIdx: 1 },
    });
    const { jobs, placed } = fakeJobs();
    const result = await sendNextNow({ prisma, jobs }, tester.id, tester.discordUserId, now);
    expect(result).toMatchObject({
      status: "decided",
      outcome: { kind: "inProgress", questionIndex: 1, microTest: { title: "Micro-test 2" } },
    });
    expect(placed).toEqual([]);
  });

  it("testeur en pause : rien n'est avancé ni placé", async () => {
    const { tester, pending } = await waiting({ testerStatus: "PAUSED" });
    const { jobs, placed } = fakeJobs();
    const result = await sendNextNow({ prisma, jobs }, tester.id, tester.discordUserId, now);
    expect(result).toMatchObject({ outcome: { kind: "testerState" }, testerStatus: "PAUSED" });
    expect(await scheduledAt(pending.id)).toEqual(new Date(now.getTime() + 47 * HOUR_MS));
    expect(placed).toEqual([]);
  });

  it("autre compte Discord, ou testeur supprimé : refusé", async () => {
    const { tester } = await waiting();
    const { jobs, placed } = fakeJobs();
    expect(await sendNextNow({ prisma, jobs }, tester.id, "autre", now)).toEqual({
      status: "notYou",
    });
    expect(await sendNextNow({ prisma, jobs }, "inconnu", "autre", now)).toEqual({
      status: "unknownTester",
    });
    expect(placed).toEqual([]);
  });
});
