import { verifyTesterLink } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { createPrismaClient, type CampaignStatus, type TesterStatus } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { DmUnavailableError, type DmMessage, type DmSender } from "../messaging";
import { schedulerTick } from "./scheduler-tick";
import { sendMicroTest, type SendMicroTestDeps } from "./send-microtest";
import { discordTester } from "../fake-tester";
import { noEmail } from "../fake-email";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "s".repeat(32);
const WEB_URL = "https://microbeta.app";
const now = new Date("2026-11-27T12:00:00Z");
const HOUR_MS = 60 * 60 * 1000;
const ownerIds: string[] = [];

/**
 * Un testeur qui a donné son accord, et un assignment SCHEDULED pour un micro-test de deux
 * questions actives (plus une archivée), arrivé à échéance une heure avant `now`.
 */
async function fixture(
  options: {
    campaignStatus?: CampaignStatus;
    deadline?: Date | null;
    testerStatus?: TesterStatus;
    scheduledAt?: Date;
    questions?: boolean;
  } = {},
) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const owner = await prisma.user.create({ data: { discordId: `owner-${suffix}`, name: "Léa" } });
  ownerIds.push(owner.id);
  const campaign = await prisma.campaign.create({
    data: {
      ownerId: owner.id,
      name: "Appli de covoiturage",
      productDescription: "Covoiturage entre étudiants",
      inviteCode: `TEST-${suffix}`,
      status: options.campaignStatus ?? "ACTIVE",
      deadline: options.deadline ?? null,
    },
  });
  const microTest = await prisma.microTest.create({
    data: {
      campaignId: campaign.id,
      position: 0,
      title: "Publier un trajet",
      instructions: "Publie un trajet vers le campus.",
      estimatedMinutes: 5,
      questions: {
        create:
          options.questions === false
            ? []
            : [
                { position: 0, type: "TEXT", prompt: "Ancienne question", archivedAt: now },
                { position: 1, type: "RATING", prompt: "Est-ce facile ?" },
                { position: 2, type: "TEXT", prompt: "Qu'est-ce qui t'a bloqué ?" },
              ],
      },
    },
  });
  const tester = discordTester(
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: `3000${suffix.replace(/\D/g, "").slice(0, 14)}`,
        displayName: "Alice",
        source: "GUILD",
        status: options.testerStatus ?? "ACTIVE",
        consentAt: new Date(now.getTime() - 24 * HOUR_MS),
      },
    }),
  );
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: microTest.id,
      scheduledAt: options.scheduledAt ?? new Date(now.getTime() - HOUR_MS),
    },
  });
  return { campaign, microTest, tester, assignment };
}

function fakeDm(impl?: (discordUserId: string, message: DmMessage) => Promise<void>) {
  const send = vi.fn(impl ?? (async () => {}));
  const dm: DmSender = { send };
  return { dm, send };
}

/** Faux pg-boss : retient les tâches placées, et refuse une clé déjà en attente (`exclusive`). */
function fakeJobs() {
  const keys = new Set<string>();
  const sent: { name: string; data: object }[] = [];
  const jobs: JobSender = {
    async send(name, data, options) {
      const key = options.singletonKey ?? "";
      if (keys.has(key)) return null;
      keys.add(key);
      sent.push({ name, data });
      return `job-${sent.length}`;
    },
  };
  const assignmentIds = () =>
    sent
      .filter((job) => job.name === "send-microtest")
      .map((job) => (job.data as { assignmentId: string }).assignmentId);
  return { jobs, assignmentIds };
}

const deps = (dm: DmSender): SendMicroTestDeps => ({
  prisma,
  dm,
  jobs: fakeJobs().jobs,
  webUrl: WEB_URL,
  testerLinkSecret: SECRET,
  email: noEmail,
});

const microTestLog = (testerId: string) =>
  prisma.outboundMessage.findMany({ where: { testerId, kind: "MICROTEST" } });

afterEach(async () => {
  // Supprimer le porteur supprime ses campagnes, testeurs, assignments et journaux d'envoi.
  await prisma.user.deleteMany({ where: { id: { in: ownerIds.splice(0) } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("scheduler-tick", () => {
  // La base de test est partagée : on vérifie la présence ou l'absence de NOS assignments,
  // pas le nombre total de tâches.
  it("place une tâche pour chaque assignment à envoyer, et seulement pour eux", async () => {
    const ready = await fixture();
    const paused = await fixture({ testerStatus: "PAUSED" });
    const optedOut = await fixture({ testerStatus: "OPTED_OUT" });
    const unreachable = await fixture({ testerStatus: "UNREACHABLE" });
    const campaignPaused = await fixture({ campaignStatus: "PAUSED" });
    const pastDeadline = await fixture({ deadline: new Date(now.getTime() - HOUR_MS) });
    const future = await fixture({ scheduledAt: new Date(now.getTime() + HOUR_MS) });
    const noQuestion = await fixture({ questions: false });
    const { jobs, assignmentIds } = fakeJobs();

    await schedulerTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    const placed = assignmentIds();
    expect(placed).toContain(ready.assignment.id);
    for (const excluded of [
      paused,
      optedOut,
      unreachable,
      campaignPaused,
      pastDeadline,
      future,
      noQuestion,
    ]) {
      expect(placed).not.toContain(excluded.assignment.id);
    }
  });

  it("deux ticks rapprochés ne placent qu'une tâche pour le même assignment", async () => {
    const { assignment } = await fixture();
    const { jobs, assignmentIds } = fakeJobs();

    await schedulerTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);
    await schedulerTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);

    expect(assignmentIds().filter((id) => id === assignment.id)).toHaveLength(1);
  });
});

describe("send-microtest", () => {
  it("envoie l'intro et la première question active, puis passe l'assignment en SENT", async () => {
    const { tester, assignment } = await fixture();
    const { dm, send } = fakeDm();

    expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("sent");

    expect(send).toHaveBeenCalledOnce();
    const [discordUserId, message] = send.mock.calls[0] ?? [];
    expect(discordUserId).toBe(tester.discordUserId);
    expect(message?.content).toContain("Publier un trajet");
    expect(message?.content).toContain("Est-ce facile ?");
    expect(message?.content).not.toContain("Ancienne question");
    expect(message?.content).toContain("1/2");
    // La campagne et le rang du micro-test (#100) : le seul micro-test actif de la campagne.
    expect(message?.content).toContain("**Appli de covoiturage** · micro-test 1 sur 1");

    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after).toMatchObject({ status: "SENT", sentAt: now, currentQuestionIdx: 0 });
    expect(await microTestLog(tester.id)).toMatchObject([{ status: "SENT" }]);
  });

  it("le bouton web porte un lien signé vers ce testeur et cet assignment", async () => {
    const { tester, assignment } = await fixture();
    const { dm, send } = fakeDm();
    await sendMicroTest(deps(dm), assignment.id, now);

    const url = JSON.stringify(send.mock.calls[0]?.[1].components).match(
      /https:\/\/microbeta\.app\/t\/([\w.-]+)/,
    );
    expect(url?.[1]).toBeDefined();
    expect(await verifyTesterLink(url?.[1] ?? "", SECRET, now)).toEqual({
      testerId: tester.id,
      assignmentId: assignment.id,
    });
  });

  it("rejouée, n'envoie pas un second message", async () => {
    const { tester, assignment } = await fixture();
    const { dm, send } = fakeDm();
    await sendMicroTest(deps(dm), assignment.id, now);

    expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("alreadySent");
    expect(send).toHaveBeenCalledOnce();
    expect(await microTestLog(tester.id)).toHaveLength(1);
  });

  it("le testeur s'est mis en pause entre le tick et l'envoi : rien ne part", async () => {
    const { tester, assignment } = await fixture();
    await prisma.tester.update({ where: { id: tester.id }, data: { status: "PAUSED" } });
    const { dm, send } = fakeDm();

    expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("notDue");
    expect(send).not.toHaveBeenCalled();
    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after.status).toBe("SCHEDULED");
  });

  it("assignment inconnu ou micro-test sans question : rien ne part", async () => {
    const { dm, send } = fakeDm();
    expect(await sendMicroTest(deps(dm), "inconnu", now)).toBe("unknownAssignment");
    const { assignment } = await fixture({ questions: false });
    expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("noQuestion");
    expect(send).not.toHaveBeenCalled();
  });

  it("sans lien configuré : envoyé quand même, sans bouton web", async () => {
    const { assignment } = await fixture();
    const { dm, send } = fakeDm();

    const outcome = await sendMicroTest(
      {
        prisma,
        dm,
        jobs: fakeJobs().jobs,
        webUrl: WEB_URL,
        testerLinkSecret: null,
        email: noEmail,
      },
      assignment.id,
      now,
    );

    expect(outcome).toBe("sent");
    // Les boutons de réponse restent, seul le bouton web disparaît.
    const components = JSON.stringify(send.mock.calls[0]?.[1].components);
    expect(components).toContain(`ans:${assignment.id}:`);
    expect(components).not.toContain(WEB_URL);
  });

  it("messages privés fermés : testeur UNREACHABLE, ignoré par le tick suivant", async () => {
    const { tester, assignment } = await fixture();
    const { dm } = fakeDm(async (id) => {
      throw new DmUnavailableError(id, "50007 Cannot send messages to this user");
    });

    expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("unreachable");

    expect(await microTestLog(tester.id)).toMatchObject([
      { status: "FAILED", error: expect.stringContaining("50007") },
    ]);
    const after = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
    expect(after.status).toBe("UNREACHABLE");

    const { jobs, assignmentIds } = fakeJobs();
    await schedulerTick({ prisma, jobs, channels: ["DISCORD", "EMAIL"] }, now);
    expect(assignmentIds()).not.toContain(assignment.id);
  });

  it("erreur passagère : échec enregistré, l'erreur remonte et l'assignment reste à envoyer", async () => {
    const { tester, assignment } = await fixture();
    const { dm } = fakeDm(async () => {
      throw new Error("ECONNRESET");
    });

    await expect(sendMicroTest(deps(dm), assignment.id, now)).rejects.toThrow("ECONNRESET");
    expect(await microTestLog(tester.id)).toMatchObject([
      { status: "FAILED", error: "ECONNRESET" },
    ]);
    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after.status).toBe("SCHEDULED");
    expect((await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } })).status).toBe(
      "ACTIVE",
    );

    // Le nouvel essai envoie bien le message : un échec n'est pas un envoi.
    const retry = fakeDm();
    expect(await sendMicroTest(deps(retry.dm), assignment.id, now)).toBe("sent");
  });

  describe("avec des documents (#84)", () => {
    const PDF = new Uint8Array([...Buffer.from("%PDF-1.4 guide de démarrage")]);

    /** Un fixture dont le micro-test a un lien (position 0) et un PDF (position 1). */
    async function withDocuments() {
      const base = await fixture();
      const link = await prisma.microTestResource.create({
        data: {
          microTestId: base.microTest.id,
          position: 0,
          kind: "LINK",
          label: "Maquette du formulaire",
          url: "https://example.com/maquette",
        },
      });
      const file = await prisma.microTestResource.create({
        data: {
          microTestId: base.microTest.id,
          position: 1,
          kind: "FILE",
          label: "Guide de démarrage",
          fileName: "guide.pdf",
          mimeType: "application/pdf",
          sizeBytes: PDF.length,
          file: { create: { data: PDF } },
        },
      });
      return { ...base, link, file };
    }

    it("un lien et un PDF arrivent avec l'intro, puis la première question", async () => {
      const { tester, assignment } = await withDocuments();
      const { dm, send } = fakeDm();

      expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("sent");

      expect(send).toHaveBeenCalledTimes(2);
      const [intro, question] = send.mock.calls.map(([id, message]) => {
        expect(id).toBe(tester.discordUserId);
        return message;
      });
      expect(intro?.content).toContain("Publier un trajet");
      expect(intro?.content).not.toContain("Est-ce facile ?");
      expect(intro?.files).toEqual([{ name: "guide.pdf", data: PDF }]);
      expect(JSON.stringify(intro?.components)).toContain("https://example.com/maquette");
      expect(JSON.stringify(intro?.components)).toContain("Maquette du formulaire");

      expect(question?.content).toContain("Est-ce facile ?");
      expect(question?.content).toContain("1/2");
      expect(question?.content).toContain(t("bot.microtest.webHint"));
      expect(intro?.content).not.toContain(t("bot.microtest.webHint"));
      expect(JSON.stringify(question?.components)).toContain(`ans:${assignment.id}:`);

      const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
      expect(after).toMatchObject({ status: "SENT", sentAt: now, currentQuestionIdx: 0 });
      // Un message, une ligne (#31) : l'intro et la première question.
      expect(await microTestLog(tester.id)).toMatchObject([{ status: "SENT" }, { status: "SENT" }]);
    });

    it("rejouée, n'envoie pas les documents deux fois", async () => {
      const { tester, assignment } = await withDocuments();
      const { dm, send } = fakeDm();
      await sendMicroTest(deps(dm), assignment.id, now);

      expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("alreadySent");
      expect(send).toHaveBeenCalledTimes(2);
      expect(await microTestLog(tester.id)).toHaveLength(2);
    });

    it("la première question échoue : assignment SENT, échec journalisé, documents pas renvoyés", async () => {
      const { tester, assignment } = await withDocuments();
      const { dm, send } = fakeDm(async (_id, message) => {
        if (!message.files) throw new Error("ECONNRESET");
      });

      expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("questionFailed");

      const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
      expect(after.status).toBe("SENT");
      const log = await microTestLog(tester.id);
      expect(log.map((m) => m.status).sort()).toEqual(["FAILED", "SENT"]);
      expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("alreadySent");
      expect(send).toHaveBeenCalledTimes(2);
    });

    it("messages privés fermés à la première question : testeur UNREACHABLE", async () => {
      const { tester, assignment } = await withDocuments();
      const { dm } = fakeDm(async (id, message) => {
        if (!message.files) throw new DmUnavailableError(id, "50007 Cannot send messages");
      });

      expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("unreachable");
      const after = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
      expect(after.status).toBe("UNREACHABLE");
    });

    it("erreur passagère sur l'intro : rien n'est marqué, le nouvel essai envoie tout", async () => {
      const { assignment } = await withDocuments();
      const { dm } = fakeDm(async () => {
        throw new Error("ECONNRESET");
      });

      await expect(sendMicroTest(deps(dm), assignment.id, now)).rejects.toThrow("ECONNRESET");
      const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
      expect(after.status).toBe("SCHEDULED");

      const retry = fakeDm();
      expect(await sendMicroTest(deps(retry.dm), assignment.id, now)).toBe("sent");
      expect(retry.send).toHaveBeenCalledTimes(2);
    });

    it("un fichier qui ne tient pas dans Discord part en bouton vers la page web signée", async () => {
      const { assignment, file } = await withDocuments();
      // La taille enregistrée décide : inutile de stocker 9 Mio pour le test.
      await prisma.microTestResource.update({
        where: { id: file.id },
        data: { sizeBytes: 9 * 1024 * 1024 },
      });
      const { dm, send } = fakeDm();

      await sendMicroTest(deps(dm), assignment.id, now);

      const intro = send.mock.calls[0]?.[1];
      expect(intro?.files).toBeUndefined();
      const url = JSON.stringify(intro?.components).match(
        new RegExp(`https://microbeta\\.app/t/([\\w.-]+)/documents/${file.id}`),
      );
      expect(await verifyTesterLink(url?.[1] ?? "", SECRET, now)).toMatchObject({
        assignmentId: assignment.id,
      });
    });

    it("un fichier supprimé entre la lecture et l'envoi est ignoré", async () => {
      const { assignment, file } = await withDocuments();
      await prisma.microTestFile.delete({ where: { resourceId: file.id } });
      const { dm, send } = fakeDm();

      expect(await sendMicroTest(deps(dm), assignment.id, now)).toBe("sent");
      expect(send.mock.calls[0]?.[1].files).toBeUndefined();
    });
  });
});
