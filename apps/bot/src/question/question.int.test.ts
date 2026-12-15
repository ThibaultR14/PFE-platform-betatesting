import { createPrismaClient, type TesterStatus } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { DmUnavailableError, type DmMessage, type DmSender } from "../messaging";
import { askOwner } from "./ask";
import { sendReply, type SendReplyDeps } from "./send-reply";
import { fakeJobs } from "../fake-jobs";
import { discordTester } from "../fake-tester";
import { noEmail } from "../fake-email";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
// Ces tâches ne placent `fallback-email` que pour un testeur avec email (aucun ici).
const { jobs } = fakeJobs();
const now = new Date("2026-12-09T10:00:00Z");
const ownerIds: string[] = [];

const randomDigits = () => `${Date.now()}${Math.random()}`.replace(/\D/g, "").slice(0, 18);

/** Une campagne lancée et un testeur qui a donné son accord. */
async function fixture(options: { testerStatus?: TesterStatus; consent?: boolean } = {}) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const owner = await prisma.user.create({ data: { discordId: `owner-${suffix}`, name: "Léa" } });
  ownerIds.push(owner.id);
  const campaign = await prisma.campaign.create({
    data: {
      ownerId: owner.id,
      name: "Appli de covoiturage",
      productDescription: "Covoiturage entre étudiants",
      inviteCode: `TEST-${suffix}`,
      status: "ACTIVE",
    },
  });
  const tester = discordTester(
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: randomDigits(),
        displayName: "Alice",
        source: "INVITE_LINK",
        status: options.testerStatus ?? "ACTIVE",
        consentAt: options.consent === false ? null : now,
      },
    }),
  );
  return { owner, campaign, tester };
}

/** Ce que fait le site quand le porteur répond (`replyToQuestion`, boîte de réception). */
async function ownerReplies(questionId: string, reply = "Oui, le permis B suffit.") {
  await prisma.testerQuestion.update({
    where: { id: questionId },
    data: { reply, repliedAt: now, status: "ANSWERED" },
  });
}

/** Une question déjà répondue par le porteur. */
async function answeredQuestion(testerId: string) {
  const question = await prisma.testerQuestion.create({
    data: { testerId, body: "Faut-il un vrai permis ?" },
  });
  await ownerReplies(question.id);
  return question;
}

function fakeDm(impl?: (discordUserId: string, message: DmMessage) => Promise<void>) {
  const send = vi.fn(impl ?? (async () => {}));
  const dm: DmSender = { send };
  return { dm, send };
}

const replyLog = (testerId: string) =>
  prisma.outboundMessage.findMany({
    where: { testerId, kind: "REPLY" },
    orderBy: { createdAt: "asc" },
  });

afterEach(async () => {
  // Supprimer le porteur supprime ses campagnes, testeurs, questions et journaux d'envoi.
  await prisma.user.deleteMany({ where: { id: { in: ownerIds.splice(0) } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("askOwner", () => {
  it("crée une question OPEN pour le porteur, texte sans espaces autour", async () => {
    const { tester } = await fixture({ testerStatus: "PAUSED" });
    const result = await askOwner(prisma, {
      testerId: tester.id,
      discordUserId: tester.discordUserId,
      body: "  Faut-il un vrai permis ?  ",
    });
    expect(result).toEqual({
      status: "asked",
      body: "Faut-il un vrai permis ?",
      campaignName: "Appli de covoiturage",
      ownerName: "Léa",
    });
    expect(await prisma.testerQuestion.findMany({ where: { testerId: tester.id } })).toMatchObject([
      { body: "Faut-il un vrai permis ?", status: "OPEN", reply: null, replySentAt: null },
    ]);
  });

  it("refuse un désinscrit, un autre compte, un testeur inconnu et un texte vide", async () => {
    const { tester } = await fixture({ testerStatus: "OPTED_OUT" });
    const me = tester.discordUserId;
    const ask = (body: string, testerId = tester.id, discordUserId = me) =>
      askOwner(prisma, { testerId, discordUserId, body });

    expect(await ask("Encore là ?")).toEqual({
      status: "notAllowed",
      testerStatus: "OPTED_OUT",
      campaignName: "Appli de covoiturage",
    });
    expect(await ask("Encore là ?", tester.id, "999")).toEqual({ status: "notYou" });
    expect(await ask("Encore là ?", "inconnu")).toEqual({ status: "unknownTester" });

    const active = await fixture();
    expect(await ask("   ", active.tester.id, active.tester.discordUserId)).toEqual({
      status: "invalid",
      error: "required",
    });
    const count = await prisma.testerQuestion.count({
      where: { testerId: { in: [tester.id, active.tester.id] } },
    });
    expect(count).toBe(0);
  });
});

/** Dépendances de `sendReply` pour un testeur Discord. */
const deps = (dm: DmSender): SendReplyDeps => ({
  prisma,
  dm,
  jobs,
  webUrl: null,
  testerLinkSecret: null,
  email: noEmail,
});

describe("sendReply", () => {
  it("de bout en bout : question posée, réponse du porteur, reçue une seule fois", async () => {
    const { tester } = await fixture();
    await askOwner(prisma, {
      testerId: tester.id,
      discordUserId: tester.discordUserId,
      body: "Faut-il un vrai permis ?",
    });
    const question = await prisma.testerQuestion.findFirstOrThrow({
      where: { testerId: tester.id, status: "OPEN" },
    });
    await ownerReplies(question.id);

    const { dm, send } = fakeDm();
    expect(await sendReply(deps(dm), question.id, now)).toBe("sent");
    expect(send).toHaveBeenCalledOnce();
    const [to, message] = send.mock.calls[0] ?? [];
    expect(to).toBe(tester.discordUserId);
    expect(message?.content).toContain(
      t("bot.question.reply", { ownerName: "Léa", campaignName: "Appli de covoiturage" }),
    );
    expect(message?.content).toContain("> Faut-il un vrai permis ?");
    expect(message?.content).toContain("Oui, le permis B suffit.");

    const after = await prisma.testerQuestion.findUniqueOrThrow({ where: { id: question.id } });
    expect(after.replySentAt).toEqual(now);
    expect(await replyLog(tester.id)).toMatchObject([{ status: "SENT" }]);

    // Tâche rejouée (nouvel essai pg-boss, redémarrage du bot) : pas de second message.
    expect(await sendReply(deps(dm), question.id, now)).toBe("alreadySent");
    expect(send).toHaveBeenCalledOnce();
    expect(await replyLog(tester.id)).toHaveLength(1);
  });

  it("deux questions du même testeur : chacune reçoit sa réponse", async () => {
    const { tester } = await fixture();
    const first = await answeredQuestion(tester.id);
    const second = await answeredQuestion(tester.id);
    const { dm, send } = fakeDm();

    expect(await sendReply(deps(dm), first.id, now)).toBe("sent");
    expect(await sendReply(deps(dm), second.id, now)).toBe("sent");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("testeur en pause : la réponse part quand même", async () => {
    const { tester } = await fixture({ testerStatus: "PAUSED" });
    const question = await answeredQuestion(tester.id);
    const { dm, send } = fakeDm();
    expect(await sendReply(deps(dm), question.id, now)).toBe("sent");
    expect(send).toHaveBeenCalledOnce();
  });

  it("testeur désinscrit entre-temps : rien ne part", async () => {
    const { tester } = await fixture();
    const question = await answeredQuestion(tester.id);
    await prisma.tester.update({ where: { id: tester.id }, data: { status: "OPTED_OUT" } });
    const { dm, send } = fakeDm();

    expect(await sendReply(deps(dm), question.id, now)).toBe("notContactable");
    expect(send).not.toHaveBeenCalled();
    expect(await replyLog(tester.id)).toHaveLength(0);
  });

  it("question pas encore répondue : rien ne part", async () => {
    const { tester } = await fixture();
    const question = await prisma.testerQuestion.create({
      data: { testerId: tester.id, body: "Faut-il un vrai permis ?" },
    });
    const { dm, send } = fakeDm();
    expect(await sendReply(deps(dm), question.id, now)).toBe("notAnswered");
    expect(send).not.toHaveBeenCalled();
  });

  it("testeur supprimé (RGPD) avant l'envoi : rien ne part", async () => {
    const { tester } = await fixture();
    const question = await answeredQuestion(tester.id);
    await prisma.tester.delete({ where: { id: tester.id } });
    const { dm, send } = fakeDm();
    expect(await sendReply(deps(dm), question.id, now)).toBe("unknownQuestion");
    expect(send).not.toHaveBeenCalled();
  });

  it("messages privés fermés : échec enregistré, testeur UNREACHABLE, sans nouvel essai", async () => {
    const { tester } = await fixture();
    const question = await answeredQuestion(tester.id);
    const { dm } = fakeDm(async (id) => {
      throw new DmUnavailableError(id, "50007 Cannot send messages to this user");
    });

    expect(await sendReply(deps(dm), question.id, now)).toBe("unreachable");
    expect(await replyLog(tester.id)).toMatchObject([
      { status: "FAILED", error: expect.stringContaining("50007") },
    ]);
    expect((await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } })).status).toBe(
      "UNREACHABLE",
    );
    const after = await prisma.testerQuestion.findUniqueOrThrow({ where: { id: question.id } });
    expect(after.replySentAt).toBeNull();
  });

  it("erreur passagère : échec enregistré, l'erreur remonte, le nouvel essai envoie", async () => {
    const { tester } = await fixture();
    const question = await answeredQuestion(tester.id);
    const { dm } = fakeDm(async () => {
      throw new Error("ECONNRESET");
    });

    await expect(sendReply(deps(dm), question.id, now)).rejects.toThrow("ECONNRESET");
    expect(await replyLog(tester.id)).toMatchObject([{ status: "FAILED", error: "ECONNRESET" }]);
    const after = await prisma.testerQuestion.findUniqueOrThrow({ where: { id: question.id } });
    expect(after.replySentAt).toBeNull();
    expect((await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } })).status).toBe(
      "ACTIVE",
    );

    const retry = fakeDm();
    expect(await sendReply(deps(retry.dm), question.id, now)).toBe("sent");
    expect(retry.send).toHaveBeenCalledOnce();
  });
});
