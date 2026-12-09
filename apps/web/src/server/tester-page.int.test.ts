import { questionSnapshot, signTesterLink } from "@microbeta/core";
import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";
import { addQuestion } from "./questions";
import { openTesterPage, submitWebAnswers, type WebSubmission } from "./tester-page";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const SECRET = "secret-de-test-des-liens-testeurs-assez-long";
const ownerIds: string[] = [];
const now = new Date();

async function setup() {
  const owner = await upsertOwner({
    discordId: `6${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  const campaign = await createCampaign(owner.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: "https://covoit.example",
    deadline: null,
    welcomeMessage: null,
  });
  const mt = (await addMicroTest(owner.id, campaign.id, {
    title: "Inscription",
    instructions: "Créez un compte.",
    estimatedMinutes: 5,
  }))!;
  const mt2 = (await addMicroTest(owner.id, campaign.id, {
    title: "Profil",
    instructions: null,
    estimatedMinutes: 5,
  }))!;
  const add = (q: Parameters<typeof addQuestion>[2]) =>
    addQuestion(owner.id, mt.id, q).then((r) => r!);
  const rating = await add({ type: "RATING", prompt: "Facile ?", options: null, required: true });
  const device = await add({
    type: "SINGLE",
    prompt: "Appareil ?",
    options: ["iPhone", "Android"],
    required: true,
  });
  const remark = await add({
    type: "TEXT",
    prompt: "Une remarque ?",
    options: null,
    required: false,
  });
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: `7${Date.now()}${Math.random()}`,
      displayName: "Bob",
      source: "INVITE_LINK",
      status: "ACTIVE",
      consentAt: now,
    },
  });
  const assignment = await prisma.assignment.create({
    data: {
      testerId: tester.id,
      microTestId: mt.id,
      scheduledAt: now,
      status: "SENT",
      sentAt: now,
    },
  });
  const token = await signTesterLink(
    { testerId: tester.id, assignmentId: assignment.id },
    SECRET,
    now,
  );
  return { campaign, mt, mt2, tester, assignment, token, rating, device, remark };
}

const submission = (entries: [id: string, version: number, values: string[]][]): WebSubmission =>
  new Map(entries.map(([id, version, values]) => [id, { version, values }]));

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("page web testeur", () => {
  it("répondre à tout le micro-test : réponses WEB, micro-test terminé, suivant planifié", async () => {
    const s = await setup();
    const page = await openTesterPage(s.token, SECRET);
    expect(page).toMatchObject({
      status: "open",
      testerName: "Bob",
      microTest: { title: "Inscription", number: 1, count: 2 },
    });

    const result = await submitWebAnswers(
      s.token,
      SECRET,
      submission([
        [s.rating.id, 1, ["4"]],
        [s.device.id, 1, ["1"]],
        [s.remark.id, 1, [""]],
      ]),
    );
    expect(result.status).toBe("completed");

    const answers = await prisma.answer.findMany({ where: { assignmentId: s.assignment.id } });
    expect(Object.fromEntries(answers.map((a) => [a.questionId, [a.value, a.channel]]))).toEqual({
      [s.rating.id]: [4, "WEB"],
      [s.device.id]: ["Android", "WEB"],
      [s.remark.id]: [null, "WEB"],
    });
    expect(answers[0]?.questionSnapshot).toMatchObject({ version: 1 });
    expect(
      await prisma.assignment.findUniqueOrThrow({ where: { id: s.assignment.id } }),
    ).toMatchObject({
      status: "COMPLETED",
      currentQuestionIdx: 3,
    });
    // Comme dans le chat : le micro-test suivant est planifié à completedAt + cadenceHours (48 h).
    const next = await prisma.assignment.findFirstOrThrow({
      where: { testerId: s.tester.id, microTestId: s.mt2.id },
    });
    expect(next.status).toBe("SCHEDULED");
    expect(result.status === "completed" && result.nextAt).toEqual(next.scheduledAt);

    // Le lien rouvert : micro-test terminé ; un second envoi ne change rien.
    expect(await openTesterPage(s.token, SECRET)).toMatchObject({ status: "completed" });
    expect(await submitWebAnswers(s.token, SECRET, submission([]))).toEqual({
      status: "alreadyCompleted",
    });
  });

  it("un testeur inactif qui répond sur le web redevient actif (#26)", async () => {
    const s = await setup();
    await prisma.tester.update({ where: { id: s.tester.id }, data: { status: "INACTIVE" } });

    const result = await submitWebAnswers(
      s.token,
      SECRET,
      submission([
        [s.rating.id, 1, ["4"]],
        [s.device.id, 1, ["0"]],
        [s.remark.id, 1, [""]],
      ]),
    );

    expect(result.status).toBe("completed");
    const tester = await prisma.tester.findUniqueOrThrow({ where: { id: s.tester.id } });
    expect(tester.status).toBe("ACTIVE");
  });

  it("reprise : les questions déjà répondues dans Discord sont montrées et sautées", async () => {
    const s = await setup();
    const rating = await prisma.question.findUniqueOrThrow({ where: { id: s.rating.id } });
    await prisma.answer.create({
      data: {
        assignmentId: s.assignment.id,
        questionId: s.rating.id,
        questionSnapshot: questionSnapshot(rating),
        value: 5,
        channel: "DISCORD",
      },
    });
    await prisma.assignment.update({
      where: { id: s.assignment.id },
      data: { status: "IN_PROGRESS" },
    });

    const page = await openTesterPage(s.token, SECRET);
    expect(page.status === "open" && page.questions.map((q) => q.answered)).toEqual([
      { value: 5 },
      null,
      null,
    ]);

    // Même si le formulaire renvoie une autre note, celle de Discord est gardée.
    const result = await submitWebAnswers(
      s.token,
      SECRET,
      submission([
        [s.rating.id, 1, ["1"]],
        [s.device.id, 1, ["0"]],
        [s.remark.id, 1, ["RAS"]],
      ]),
    );
    expect(result.status).toBe("completed");
    const kept = await prisma.answer.findUniqueOrThrow({
      where: {
        assignmentId_questionId: { assignmentId: s.assignment.id, questionId: s.rating.id },
      },
    });
    expect([kept.value, kept.channel]).toEqual([5, "DISCORD"]);
  });

  it("une erreur : rien n'est enregistré, l'erreur est donnée par question", async () => {
    const s = await setup();
    const result = await submitWebAnswers(
      s.token,
      SECRET,
      submission([
        [s.rating.id, 1, ["4"]],
        [s.device.id, 1, []],
        [s.remark.id, 1, [""]],
      ]),
    );
    expect(result).toEqual({ status: "errors", errors: { [s.device.id]: "required" } });
    expect(await prisma.answer.count({ where: { assignmentId: s.assignment.id } })).toBe(0);
    expect(
      (await prisma.assignment.findUniqueOrThrow({ where: { id: s.assignment.id } })).status,
    ).toBe("SENT");
  });

  it("une question modifiée depuis l'ouverture de la page : rien n'est enregistré", async () => {
    const s = await setup();
    await prisma.question.update({ where: { id: s.device.id }, data: { version: 2 } });
    const result = await submitWebAnswers(
      s.token,
      SECRET,
      submission([
        [s.rating.id, 1, ["4"]],
        [s.device.id, 1, ["0"]],
        [s.remark.id, 1, [""]],
      ]),
    );
    expect(result).toEqual({ status: "stale" });
    expect(await prisma.answer.count({ where: { assignmentId: s.assignment.id } })).toBe(0);
  });

  it("jeton expiré, modifié ou d'un autre secret : refusé", async () => {
    const s = await setup();
    const in8days = new Date(now.getTime() + 8 * 24 * 3_600_000);
    expect(await openTesterPage(s.token, SECRET, in8days)).toEqual({ status: "invalid" });
    expect(await openTesterPage(`${s.token.slice(0, -3)}abc`, SECRET)).toEqual({
      status: "invalid",
    });
    expect(await openTesterPage(s.token, `${SECRET}-autre`)).toEqual({ status: "invalid" });
    expect(await submitWebAnswers(s.token, SECRET, submission([]), in8days)).toEqual({
      status: "invalid",
    });
    // Jeton valide mais qui associe ce testeur à l'assignment d'un autre : refusé.
    const other = await setup();
    const forged = await signTesterLink(
      { testerId: s.tester.id, assignmentId: other.assignment.id },
      SECRET,
    );
    expect(await openTesterPage(forged, SECRET)).toEqual({ status: "invalid" });
  });

  it("micro-test pas encore envoyé, ou testeur désinscrit : pas de formulaire", async () => {
    const s = await setup();
    await prisma.assignment.update({
      where: { id: s.assignment.id },
      data: { status: "SCHEDULED", sentAt: null },
    });
    expect(await openTesterPage(s.token, SECRET)).toEqual({ status: "notSent" });
    await prisma.tester.update({ where: { id: s.tester.id }, data: { status: "OPTED_OUT" } });
    expect(await openTesterPage(s.token, SECRET)).toEqual({ status: "optedOut" });
  });
});
