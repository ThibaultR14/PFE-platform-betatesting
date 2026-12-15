import { verifyParticipationLink, verifyTesterLink } from "@microbeta/core";
import {
  acceptConsent,
  createPrismaClient,
  registerTester,
  type CampaignStatus,
  type TesterStatus,
} from "@microbeta/db";
import { PermanentJobError } from "@microbeta/jobs";
import { afterAll, describe, expect, it } from "vitest";
import { fakeEmail } from "../fake-email";
import { fakeJobs } from "../fake-jobs";
import type { DmSender } from "../messaging";
import { schedulerTick } from "../microtest/scheduler-tick";
import { sendMicroTest } from "../microtest/send-microtest";
import { sendReply } from "../question/send-reply";
import { reminderTick } from "../reminder/reminder-tick";
import { sendReminder } from "../reminder/send-reminder";
import { sendWelcome } from "../welcome/send-welcome";
import { EmailRejectedError, type EmailSender } from "./sender";

// Un testeur inscrit par email (#107) : chaque tâche lui écrit par email, jamais sur Discord.

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "s".repeat(32);
const WEB_URL = "https://pipette.app";
const now = new Date("2026-12-15T12:00:00Z");
const HOUR_MS = 60 * 60 * 1000;
const hours = (count: number) => new Date(now.getTime() + count * HOUR_MS);
const ownerIds: string[] = [];

const noDm: DmSender = {
  async send() {
    throw new Error("Un testeur par email ne reçoit rien sur Discord.");
  },
};

const deps = (email: EmailSender) => ({
  prisma,
  dm: noDm,
  email,
  jobs: fakeJobs().jobs,
  webUrl: WEB_URL,
  testerLinkSecret: SECRET,
});

/** Une campagne lancée avec deux micro-tests, et un testeur par email actif. */
async function fixture(
  options: { testerStatus?: TesterStatus; campaignStatus?: CampaignStatus } = {},
) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const status = options.testerStatus ?? "ACTIVE";
  const owner = await prisma.user.create({ data: { discordId: `owner-${suffix}`, name: "Léa" } });
  ownerIds.push(owner.id);
  const campaign = await prisma.campaign.create({
    data: {
      ownerId: owner.id,
      name: "Covoit",
      productDescription: "Covoiturage entre étudiants",
      inviteCode: `TEST-${suffix}`,
      status: options.campaignStatus ?? "ACTIVE",
    },
  });
  const [first, second] = await Promise.all(
    ["Publier un trajet", "Réserver"].map((title, position) =>
      prisma.microTest.create({
        data: {
          campaignId: campaign.id,
          position,
          title,
          questions: { create: { position: 0, type: "YESNO", prompt: "Facile ?" } },
        },
      }),
    ),
  );
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      channel: "EMAIL",
      email: `alice-${suffix}@exemple.fr`,
      displayName: "Alice",
      source: "INVITE_LINK",
      status,
      consentAt: status === "INVITED" ? null : now,
    },
  });
  return { campaign, first: first!, second: second!, tester };
}

/** Le premier micro-test, planifié (à échéance) ou déjà envoyé. */
async function assign(
  { tester, first }: Awaited<ReturnType<typeof fixture>>,
  sentAt: Date | null = null,
) {
  return prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: first.id,
      scheduledAt: now,
      ...(sentAt ? { status: "SENT" as const, sentAt } : {}),
    },
  });
}

const journal = (testerId: string) =>
  prisma.outboundMessage.findMany({
    where: { testerId },
    orderBy: { createdAt: "asc" },
    select: { kind: true, status: true, error: true },
  });

/** Le jeton du premier lien `/<chemin>/<jeton>` d'un texte. */
const tokenOf = (text: string, path: string) =>
  new RegExp(`${WEB_URL}/${path}/([\\w.-]+)`).exec(text)?.[1] ?? "";

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("inscription", () => {
  it("une adresse par campagne, mais partagée avec l'email de secours d'un testeur Discord", async () => {
    const { campaign, tester } = await fixture();
    const email = tester.email ?? "";
    const base = { campaignId: campaign.id, displayName: "Bob", source: "INVITE_LINK" } as const;

    expect(await registerTester(prisma, { ...base, channel: "EMAIL", email })).toEqual({
      status: "exists",
    });
    const discord = (id: string) =>
      registerTester(prisma, { ...base, channel: "DISCORD", discordUserId: id, email });
    expect(await discord(`d1-${email}`)).toMatchObject({ status: "created" });
    expect(await discord(`d2-${email}`)).toMatchObject({ status: "created" });
  });

  it("la base refuse un testeur sans moyen de le joindre", async () => {
    const { campaign } = await fixture();
    const base = { campaignId: campaign.id, displayName: "Bob", source: "INVITE_LINK" } as const;
    await expect(prisma.tester.create({ data: { ...base, channel: "EMAIL" } })).rejects.toThrow();
    await expect(
      prisma.tester.create({ data: { ...base, channel: "DISCORD", email: "b@exemple.fr" } }),
    ).rejects.toThrow();
  });
});

describe("send-welcome", () => {
  it("envoie le mail de confirmation, dont le lien mène à ce testeur", async () => {
    const { tester } = await fixture({ testerStatus: "INVITED" });
    const { email, sent } = fakeEmail();

    expect(await sendWelcome(deps(email), tester.id, now)).toBe("sent");

    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(tester.email);
    // Adresse pas encore vérifiée : rien de ce que l'inscrit a tapé.
    expect(sent[0]?.text).not.toContain("Alice");
    const token = tokenOf(sent[0]?.text ?? "", "participation");
    expect(await verifyParticipationLink(token, SECRET, now)).toBe(tester.id);
    expect(await journal(tester.id)).toEqual([{ kind: "WELCOME", status: "SENT", error: null }]);
    // Recevoir le mail ne vaut pas accord.
    expect(await prisma.tester.findUnique({ where: { id: tester.id } })).toMatchObject({
      status: "INVITED",
      consentAt: null,
    });
  });

  it("peut être redemandé, mais ni tout de suite ni sans fin", async () => {
    const { tester } = await fixture({ testerStatus: "INVITED" });
    const { email, sent } = fakeEmail();
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);

    expect(await sendWelcome(deps(email), tester.id, at(0))).toBe("sent");
    expect(await sendWelcome(deps(email), tester.id, at(1))).toBe("alreadySent");
    expect(await sendWelcome(deps(email), tester.id, at(11))).toBe("sent");
    expect(await sendWelcome(deps(email), tester.id, at(22))).toBe("sent");
    expect(await sendWelcome(deps(email), tester.id, at(1_000))).toBe("alreadySent");
    expect(new Set(sent.map((message) => message.idempotencyKey)).size).toBe(3);
  });

  it("rien après l'accord ni après un stop", async () => {
    const { email, sent } = fakeEmail();
    for (const testerStatus of ["ACTIVE", "OPTED_OUT"] as const) {
      const { tester } = await fixture({ testerStatus });
      expect(await sendWelcome(deps(email), tester.id, now)).toBe("notInvited");
    }
    expect(sent).toEqual([]);
  });
});

describe("accord et send-microtest", () => {
  it("rien avant l'accord ; ensuite le scheduler place le premier micro-test, envoyé par email", async () => {
    const { tester, first } = await fixture({ testerStatus: "INVITED" });
    const tick = async () => {
      const { jobs, sent } = fakeJobs();
      await schedulerTick({ prisma, jobs, channels: ["EMAIL"] }, now);
      const assignments = await prisma.assignment.findMany({ where: { testerId: tester.id } });
      const ids = new Set(assignments.map((a) => a.id));
      return sent.filter(
        (job) => "assignmentId" in job.data && ids.has(String(job.data.assignmentId)),
      );
    };
    expect(await tick()).toEqual([]);

    expect(await acceptConsent(prisma, tester.id, "link", now)).toBe("accepted");
    expect(await tick()).toHaveLength(1);

    const assignment = await prisma.assignment.findFirstOrThrow({
      where: { testerId: tester.id, microTestId: first.id },
    });
    const { email, sent } = fakeEmail();
    expect(await sendMicroTest(deps(email), assignment.id, now)).toBe("sent");

    expect(sent[0]).toMatchObject({
      to: tester.email,
      subject: "Covoit, micro-test 1 sur 2 : Publier un trajet",
    });
    const token = tokenOf(sent[0]?.text ?? "", "t");
    // Le lien d'un mail dure bien plus que les 7 jours de ceux de Discord.
    expect(await verifyTesterLink(token, SECRET, hours(24 * 100))).toEqual({
      testerId: tester.id,
      assignmentId: assignment.id,
    });
    expect(await prisma.assignment.findUnique({ where: { id: assignment.id } })).toMatchObject({
      status: "SENT",
      sentAt: now,
    });

    // Rejouée : rien de plus.
    expect(await sendMicroTest(deps(email), assignment.id, now)).toBe("alreadySent");
    expect(sent).toHaveLength(1);
  });

  it("le scheduler laisse de côté les canaux pas configurés", async () => {
    const context = await fixture();
    const assignment = await assign(context);
    const placed = async (channels: ("DISCORD" | "EMAIL")[]) => {
      const { jobs, sent } = fakeJobs();
      await schedulerTick({ prisma, jobs, channels }, now);
      return sent.some(
        (job) => "assignmentId" in job.data && job.data.assignmentId === assignment.id,
      );
    };
    expect(await placed(["DISCORD"])).toBe(false);
    expect(await placed(["DISCORD", "EMAIL"])).toBe(true);
  });

  it("refus du service : échec définitif et journalisé, micro-test toujours à envoyer", async () => {
    const context = await fixture();
    const assignment = await assign(context);
    const { email } = fakeEmail(new EmailRejectedError(403, "domaine pas vérifié"));

    await expect(sendMicroTest(deps(email), assignment.id, now)).rejects.toBeInstanceOf(
      PermanentJobError,
    );

    expect(await journal(context.tester.id)).toEqual([
      { kind: "MICROTEST", status: "FAILED", error: "Email refusé (403) : domaine pas vérifié" },
    ]);
    expect(await prisma.assignment.findUnique({ where: { id: assignment.id } })).toMatchObject({
      status: "SCHEDULED",
    });
    expect(await prisma.tester.findUnique({ where: { id: context.tester.id } })).toMatchObject({
      status: "ACTIVE",
    });
  });

  it("un nouvel essai reprend la même clé : l'email déjà accepté ne repart pas", async () => {
    const context = await fixture();
    const assignment = await assign(context);
    const keys: string[] = [];
    const email: EmailSender = {
      async send({ idempotencyKey }) {
        keys.push(idempotencyKey);
        if (keys.length === 1) throw new Error("délai dépassé");
      },
    };
    await expect(sendMicroTest(deps(email), assignment.id, now)).rejects.toThrow("délai dépassé");
    expect(await sendMicroTest(deps(email), assignment.id, hours(1))).toBe("sent");
    expect(keys[0]).toBe(keys[1]);
  });

  it("sans lien vers le site, n'envoie pas un email inutile", async () => {
    const context = await fixture();
    const assignment = await assign(context);
    const { email, sent } = fakeEmail();
    await expect(
      sendMicroTest({ ...deps(email), webUrl: null }, assignment.id, now),
    ).rejects.toThrow("PUBLIC_WEB_URL");
    expect(sent).toEqual([]);
  });
});

describe("relances", () => {
  it("relance 1, relance 2, puis inactif, aux mêmes délais que sur Discord", async () => {
    const context = await fixture();
    const assignment = await assign(context, now);
    const { email, sent } = fakeEmail();
    /** Un tick à `now + h`, puis les relances qu'il a placées pour ce micro-test. */
    const tickAt = async (h: number) => {
      const { jobs, sent: placed } = fakeJobs();
      await reminderTick({ prisma, jobs, channels: ["EMAIL"] }, hours(h));
      for (const { data } of placed) {
        const payload = data as { assignmentId: string; reminderNumber: 1 | 2 };
        if (payload.assignmentId !== assignment.id) continue;
        expect(await sendReminder(deps(email), payload, hours(h))).toBe("sent");
      }
      return sent.length;
    };

    expect(await tickAt(23)).toBe(0);
    expect(await tickAt(24)).toBe(1);
    expect(await tickAt(25)).toBe(1);
    expect(await tickAt(72)).toBe(2);
    expect(sent.map((message) => message.subject)).toEqual([
      expect.stringContaining("Petit rappel"),
      expect.stringContaining("Dernier rappel"),
    ]);
    const token = tokenOf(sent[1]?.text ?? "", "t");
    expect(await verifyTesterLink(token, SECRET, hours(72))).toMatchObject({
      assignmentId: assignment.id,
    });

    expect(await tickAt(120)).toBe(2);
    expect(await prisma.tester.findUnique({ where: { id: context.tester.id } })).toMatchObject({
      status: "INACTIVE",
    });
  });

  it("une relance rejouée ne part qu'une fois ; celle d'après une reprise a une autre clé", async () => {
    const context = await fixture();
    const assignment = await assign(context, now);
    const { email, sent } = fakeEmail();
    const payload = { assignmentId: assignment.id, reminderNumber: 1 as const };

    expect(await sendReminder(deps(email), payload, hours(24))).toBe("sent");
    expect(await sendReminder(deps(email), payload, hours(24))).toBe("alreadySent");
    // « Reprendre » remet le compteur à zéro.
    await prisma.assignment.update({ where: { id: assignment.id }, data: { reminderCount: 0 } });
    expect(await sendReminder(deps(email), payload, hours(30))).toBe("sent");
    expect(sent).toHaveLength(2);
    expect(sent[0]?.idempotencyKey).not.toBe(sent[1]?.idempotencyKey);
  });

  it("rien pour un testeur en pause ou désinscrit", async () => {
    const { email, sent } = fakeEmail();
    for (const testerStatus of ["PAUSED", "OPTED_OUT"] as const) {
      const context = await fixture({ testerStatus });
      const assignment = await assign(context, now);
      expect(
        await sendReminder(
          deps(email),
          { assignmentId: assignment.id, reminderNumber: 1 },
          hours(24),
        ),
      ).toBe("testerUnavailable");
    }
    expect(sent).toEqual([]);
  });
});

describe("reply", () => {
  it("envoie la réponse du porteur une seule fois, et jamais après un stop", async () => {
    const { email, sent } = fakeEmail();
    const ask = async (testerStatus: TesterStatus) => {
      const { tester } = await fixture({ testerStatus });
      return prisma.testerQuestion.create({
        data: { testerId: tester.id, body: "Un permis ?", reply: "Non !", status: "ANSWERED" },
      });
    };

    const question = await ask("PAUSED");
    expect(await sendReply(deps(email), question.id, now)).toBe("sent");
    expect(await sendReply(deps(email), question.id, now)).toBe("alreadySent");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.text).toContain("Non !");

    const late = await ask("OPTED_OUT");
    expect(await sendReply(deps(email), late.id, now)).toBe("notContactable");
    expect(sent).toHaveLength(1);
  });
});
