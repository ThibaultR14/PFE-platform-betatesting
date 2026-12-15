import { verifyTesterLink } from "@microbeta/core";
import { createPrismaClient, type CampaignStatus, type TesterStatus } from "@microbeta/db";
import { PermanentJobError } from "@microbeta/jobs";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { fakeJobs } from "../fake-jobs";
import { DmUnavailableError, type DmSender } from "../messaging";
import { sendMicroTest } from "../microtest/send-microtest";
import { sendFallbackEmail, type SendFallbackEmailDeps } from "./send-fallback-email";
import { EmailRejectedError, type Email, type EmailSender } from "./sender";
import { discordTester } from "../fake-tester";
import { noEmail } from "../fake-email";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "s".repeat(32);
const WEB_URL = "https://pipette.app";
const now = new Date("2026-12-10T12:00:00Z");
const HOUR_MS = 60 * 60 * 1000;
const ownerIds: string[] = [];

/**
 * Une campagne lancée, un micro-test d'une question et un testeur injoignable qui a donné son
 * accord et son email, avec un assignment `SCHEDULED` arrivé à échéance (le micro-test que Discord
 * a refusé).
 */
async function fixture(
  options: {
    campaignStatus?: CampaignStatus;
    testerStatus?: TesterStatus;
    email?: string | null;
    scheduledAt?: Date;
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
    },
  });
  const microTest = await prisma.microTest.create({
    data: {
      campaignId: campaign.id,
      position: 0,
      title: "Publier un trajet",
      instructions: "Publie un trajet vers le campus.",
      estimatedMinutes: 5,
      questions: { create: [{ position: 0, type: "RATING", prompt: "Est-ce facile ?" }] },
    },
  });
  const tester = discordTester(
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: `3000${suffix.replace(/\D/g, "").slice(0, 14)}`,
        displayName: "Alice",
        email: options.email === undefined ? "alice@example.com" : options.email,
        source: "GUILD",
        status: options.testerStatus ?? "UNREACHABLE",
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

function fakeEmail() {
  const send = vi.fn<EmailSender["send"]>(async () => {});
  return { email: { send } satisfies EmailSender, send };
}

const deps = (email: EmailSender): SendFallbackEmailDeps => ({
  prisma,
  email,
  webUrl: WEB_URL,
  testerLinkSecret: SECRET,
});

const emailLog = (testerId: string) =>
  prisma.outboundMessage.findMany({
    where: { testerId, kind: "FALLBACK_EMAIL" },
    orderBy: { createdAt: "asc" },
  });

/** Le lien `/t/<jeton>` de l'email, et l'assignment que désigne son jeton. */
async function linkedAssignment(sent: Email | undefined) {
  const token = /\/t\/(\S+)/.exec(sent?.text ?? "")?.[1];
  if (!token) return null;
  const claims = await verifyTesterLink(token, SECRET, now);
  return claims?.assignmentId ?? null;
}

afterEach(async () => {
  // Supprimer le porteur supprime ses campagnes, testeurs, assignments et journaux d'envoi.
  await prisma.user.deleteMany({ where: { id: { in: ownerIds.splice(0) } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("fallback-email (#30)", () => {
  it("de bout en bout : 50007 sur un micro-test → injoignable, une tâche, un email avec le lien", async () => {
    const { tester, assignment } = await fixture({ testerStatus: "ACTIVE" });
    const { jobs, sent: placed } = fakeJobs();
    const closed: DmSender = {
      send: async () => {
        throw new DmUnavailableError(tester.discordUserId, "50007 Cannot send messages");
      },
    };

    const outcome = await sendMicroTest(
      { prisma, dm: closed, jobs, webUrl: WEB_URL, testerLinkSecret: SECRET, email: noEmail },
      assignment.id,
      now,
    );

    expect(outcome).toBe("unreachable");
    expect(placed).toEqual([{ name: "fallback-email", data: { testerId: tester.id } }]);

    const { email, send } = fakeEmail();
    expect(await sendFallbackEmail(deps(email), tester.id, { jobId: "job-1", now })).toBe("sent");

    expect(send).toHaveBeenCalledOnce();
    const sent = send.mock.calls[0]?.[0];
    expect(sent).toMatchObject({
      to: "alice@example.com",
      idempotencyKey: "fallback-email/job-1",
    });
    expect(sent?.text).toContain("« Publier un trajet »");
    expect(await linkedAssignment(sent)).toBe(assignment.id);

    // Remis par email : la page web l'accepte, et le scheduler ne le renverra pas.
    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after).toMatchObject({ status: "SENT", sentAt: now, currentQuestionIdx: 0 });
    expect(await emailLog(tester.id)).toMatchObject([{ status: "SENT", error: null }]);
  });

  it("rejouée : n'envoie pas un second email", async () => {
    const { tester } = await fixture();
    const { email, send } = fakeEmail();

    await sendFallbackEmail(deps(email), tester.id, { jobId: "job-1", now });
    expect(await sendFallbackEmail(deps(email), tester.id, { jobId: "job-2", now })).toBe(
      "alreadySent",
    );

    expect(send).toHaveBeenCalledOnce();
    expect(await emailLog(tester.id)).toHaveLength(1);
  });

  it("micro-test déjà en cours : le lien pointe vers lui, sans rien changer", async () => {
    const { tester, assignment } = await fixture();
    const sentAt = new Date(now.getTime() - 5 * HOUR_MS);
    await prisma.assignment.update({
      where: { id: assignment.id },
      data: { status: "IN_PROGRESS", sentAt },
    });
    const { email, send } = fakeEmail();

    expect(await sendFallbackEmail(deps(email), tester.id, { jobId: "j", now })).toBe("sent");

    expect(await linkedAssignment(send.mock.calls[0]?.[0])).toBe(assignment.id);
    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after).toMatchObject({ status: "IN_PROGRESS", sentAt });
  });

  it("aucun micro-test à faire maintenant : email sans lien, rien n'est marqué envoyé", async () => {
    const { tester, assignment } = await fixture({
      scheduledAt: new Date(now.getTime() + 24 * HOUR_MS),
    });
    const { email, send } = fakeEmail();

    expect(await sendFallbackEmail(deps(email), tester.id, { jobId: "j", now })).toBe("sent");

    expect(send.mock.calls[0]?.[0].text).not.toContain("/t/");
    expect(send.mock.calls[0]?.[0].text).toContain("/reprendre");
    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after.status).toBe("SCHEDULED");
  });

  it("sans lien configuré : email sans lien, micro-test pas marqué envoyé", async () => {
    const { tester, assignment } = await fixture();
    const { email, send } = fakeEmail();

    await sendFallbackEmail({ ...deps(email), testerLinkSecret: null }, tester.id, {
      jobId: "j",
      now,
    });

    expect(send.mock.calls[0]?.[0].text).not.toContain("/t/");
    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after.status).toBe("SCHEDULED");
  });

  it.each<[string, Parameters<typeof fixture>[0], string]>([
    ["sans email", { email: null }, "noEmail"],
    ["revenu sur Discord", { testerStatus: "ACTIVE" }, "notContactable"],
    ["désinscrit", { testerStatus: "OPTED_OUT" }, "notContactable"],
    ["campagne terminée", { campaignStatus: "DONE" }, "campaignOver"],
  ])("%s : rien n'est envoyé", async (_label, options, expected) => {
    const { tester } = await fixture(options);
    const { email, send } = fakeEmail();

    expect(await sendFallbackEmail(deps(email), tester.id, { jobId: "j", now })).toBe(expected);

    expect(send).not.toHaveBeenCalled();
    expect(await emailLog(tester.id)).toEqual([]);
  });

  it("testeur supprimé entre-temps : rien", async () => {
    const { email, send } = fakeEmail();
    expect(await sendFallbackEmail(deps(email), "inconnu", { jobId: "j", now })).toBe(
      "unknownTester",
    );
    expect(send).not.toHaveBeenCalled();
  });

  it("refus de Resend (adresse invalide) : FAILED et échec définitif", async () => {
    const { tester, assignment } = await fixture();
    const error = new EmailRejectedError(422, "Invalid `to` field");
    const email: EmailSender = {
      send: async () => {
        throw error;
      },
    };

    const sending = sendFallbackEmail(deps(email), tester.id, { jobId: "j", now });

    await expect(sending).rejects.toBeInstanceOf(PermanentJobError);
    await expect(sending).rejects.toMatchObject({ cause: error });
    expect(await emailLog(tester.id)).toMatchObject([
      { status: "FAILED", error: expect.stringContaining("422") },
    ]);
    const after = await prisma.assignment.findUniqueOrThrow({ where: { id: assignment.id } });
    expect(after.status).toBe("SCHEDULED");
  });

  it("erreur passagère : FAILED et relancée, puis le nouvel essai envoie", async () => {
    const { tester } = await fixture();
    const error = new Error("Resend indisponible (503)");
    const failing: EmailSender = {
      send: async () => {
        throw error;
      },
    };

    await expect(sendFallbackEmail(deps(failing), tester.id, { jobId: "j", now })).rejects.toBe(
      error,
    );
    const retry = fakeEmail();
    expect(await sendFallbackEmail(deps(retry.email), tester.id, { jobId: "j", now })).toBe("sent");

    expect(await emailLog(tester.id)).toMatchObject([{ status: "FAILED" }, { status: "SENT" }]);
  });

  it("nouvel incident après un message privé réussi : nouvel email", async () => {
    const { tester } = await fixture();
    const { email, send } = fakeEmail();
    await sendFallbackEmail(deps(email), tester.id, { jobId: "j1", now });

    // Le testeur a repris, un message privé est passé, puis Discord refuse de nouveau.
    await prisma.outboundMessage.create({
      data: {
        testerId: tester.id,
        kind: "MICROTEST",
        status: "SENT",
        createdAt: new Date(Date.now() + 1000),
      },
    });
    expect(await sendFallbackEmail(deps(email), tester.id, { jobId: "j2", now })).toBe("sent");
    expect(send).toHaveBeenCalledTimes(2);
  });
});
