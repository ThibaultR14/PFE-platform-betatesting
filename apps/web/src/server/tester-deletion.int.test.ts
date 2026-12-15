import { createPrismaClient, type PrismaClient } from "@microbeta/db";
import { SEED_COUNTS, seed } from "@microbeta/db/seed";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { exportCampaignAnswers } from "./export";
import { getCampaignProgress } from "./progress";
import { getCampaignResults } from "./results";
import { deleteOwnerTester, deleteTesterRecords, findTesterRecords } from "./tester-deletion";

// Le seed vide la base de test : les fichiers d'intégration tournent un par un.
const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const NOW = new Date("2026-12-06T12:00:00Z");

let ownerId: string;
let campaignId: string;

beforeEach(async () => {
  await seed(prisma, NOW);
  const campaign = await prisma.campaign.findFirstOrThrow();
  ownerId = campaign.ownerId;
  campaignId = campaign.id;
});

afterAll(async () => {
  await prisma.$disconnect();
});

/** Un testeur du seed qui a des réponses et a posé une question au porteur. */
async function testerWithData() {
  return prisma.tester.findFirstOrThrow({
    where: { assignments: { some: { answers: { some: {} } } }, questions: { some: {} } },
    include: {
      assignments: { include: { answers: true } },
      questions: true,
      outboundMessages: true,
    },
  });
}

/** Cherche une chaîne dans toutes les tables liées aux testeurs, en texte brut (JSON compris). */
async function traces(db: PrismaClient, needle: string) {
  const rows = await db.$queryRaw<{ n: bigint }[]>`
    SELECT (
      (SELECT COUNT(*) FROM "Tester" t WHERE t::text LIKE ${"%" + needle + "%"}) +
      (SELECT COUNT(*) FROM "Assignment" a WHERE a::text LIKE ${"%" + needle + "%"}) +
      (SELECT COUNT(*) FROM "Answer" a WHERE a::text LIKE ${"%" + needle + "%"}) +
      (SELECT COUNT(*) FROM "TesterQuestion" q WHERE q::text LIKE ${"%" + needle + "%"}) +
      (SELECT COUNT(*) FROM "OutboundMessage" o WHERE o::text LIKE ${"%" + needle + "%"})
    ) AS n
  `;
  return Number(rows[0]?.n ?? 0);
}

describe("deleteOwnerTester", () => {
  it("efface le testeur et tout ce qui le concerne, sans toucher aux autres", async () => {
    const tester = await testerWithData();
    const answers = tester.assignments.flatMap((a) => a.answers);
    expect(answers.length).toBeGreaterThan(0);
    expect(await traces(prisma, tester.id)).toBeGreaterThan(0);

    expect(await deleteOwnerTester(ownerId, tester.id)).toBe("deleted");

    expect(await prisma.tester.findUnique({ where: { id: tester.id } })).toBeNull();
    expect(await traces(prisma, tester.id)).toBe(0);
    expect(await traces(prisma, tester.discordUserId ?? "")).toBe(0);
    expect(await traces(prisma, tester.displayName)).toBe(0);
    for (const q of tester.questions) expect(await traces(prisma, q.body)).toBe(0);

    expect(await prisma.tester.count()).toBe(SEED_COUNTS.tester - 1);
    expect(await prisma.answer.count()).toBe(SEED_COUNTS.answer - answers.length);
    expect(await prisma.assignment.count()).toBe(
      SEED_COUNTS.assignment - tester.assignments.length,
    );
    expect(await prisma.testerQuestion.count()).toBe(
      SEED_COUNTS.testerQuestion - tester.questions.length,
    );
    expect(await prisma.outboundMessage.count()).toBe(
      SEED_COUNTS.outboundMessage - tester.outboundMessages.length,
    );
    // Le corpus reste intact.
    expect(await prisma.question.count()).toBe(SEED_COUNTS.question);
  });

  it("le tableau de bord, les résultats et l'export se recalculent sans lui", async () => {
    const tester = await testerWithData();
    const answers = tester.assignments.flatMap((a) => a.answers).length;
    const before = await getCampaignResults(ownerId, campaignId);

    await deleteOwnerTester(ownerId, tester.id);

    const progress = await getCampaignProgress(ownerId, campaignId, NOW);
    expect(progress?.rows.map((r) => r.id)).not.toContain(tester.id);
    expect(progress?.rows).toHaveLength(SEED_COUNTS.tester - 1);

    const after = await getCampaignResults(ownerId, campaignId);
    expect(after?.answerCount).toBe((before?.answerCount ?? 0) - answers);

    const csv = await exportCampaignAnswers(ownerId, campaignId, NOW);
    expect(JSON.stringify(csv)).not.toContain(tester.displayName);
  });

  it("refuse un testeur d'un autre porteur, ou inconnu", async () => {
    const tester = await testerWithData();
    const other = await prisma.user.create({
      data: { discordId: "100000000000000099", name: "Autre" },
    });

    expect(await deleteOwnerTester(other.id, tester.id)).toBe("notFound");
    expect(await deleteOwnerTester(ownerId, "inconnu")).toBe("notFound");
    expect(await prisma.tester.count()).toBe(SEED_COUNTS.tester);
  });
});

describe("côté admin", () => {
  it("retrouve et efface toutes les participations d'un compte Discord", async () => {
    const david = await prisma.tester.findFirstOrThrow({ where: { email: { not: null } } });
    const discordUserId = david.discordUserId ?? "";
    const identifier = { kind: "discord", discordUserId } as const;
    // Le même compte Discord dans une seconde campagne d'un autre porteur.
    const other = await prisma.user.create({
      data: { discordId: "100000000000000099", name: "Autre porteur" },
    });
    const otherCampaign = await prisma.campaign.create({
      data: {
        ownerId: other.id,
        name: "Autre campagne",
        productDescription: "Autre produit.",
        inviteCode: "OTHER-1",
      },
    });
    await prisma.tester.create({
      data: {
        campaignId: otherCampaign.id,
        discordUserId,
        displayName: "David bis",
        source: "INVITE_LINK",
      },
    });

    const records = await findTesterRecords(identifier);
    expect(records.map((r) => r.campaignName).sort()).toEqual([
      "Appli de covoiturage étudiant",
      "Autre campagne",
    ]);
    expect(records.find((r) => r.campaignName === "Autre campagne")).toMatchObject({
      ownerName: "Autre porteur",
      displayName: "David bis",
      answers: 0,
    });

    expect(await deleteTesterRecords(identifier)).toBe(2);
    expect(await findTesterRecords(identifier)).toEqual([]);
    expect(await traces(prisma, discordUserId)).toBe(0);
    expect(await traces(prisma, david.email ?? "")).toBe(0);
    expect(await prisma.tester.count()).toBe(SEED_COUNTS.tester - 1);
  });

  it("un compte inconnu : rien à effacer", async () => {
    const unknown = { kind: "discord", discordUserId: "999999999999999999" } as const;
    expect(await findTesterRecords(unknown)).toEqual([]);
    expect(await deleteTesterRecords(unknown)).toBe(0);
  });

  it("par email : testeur par email et email de secours, casse ignorée, sans joker", async () => {
    const tester = (email: string, discordUserId: string | null) =>
      prisma.tester.create({
        data: {
          campaignId,
          channel: discordUserId ? "DISCORD" : "EMAIL",
          discordUserId,
          email,
          displayName: email,
          source: "INVITE_LINK",
        },
      });
    await tester("jean_paul@example.fr", null);
    await tester("Jean_Paul@example.fr", "100000000000000077");
    // `_` est un joker de LIKE : cette adresse d'une autre personne ne doit pas partir avec.
    const other = await tester("jeanxpaul@example.fr", null);

    const identifier = { kind: "email", email: "jean_paul@EXAMPLE.fr" } as const;
    expect((await findTesterRecords(identifier)).map((r) => r.displayName).sort()).toEqual([
      "Jean_Paul@example.fr",
      "jean_paul@example.fr",
    ]);
    expect(await deleteTesterRecords(identifier)).toBe(2);
    expect(await findTesterRecords(identifier)).toEqual([]);
    expect(await prisma.tester.findUnique({ where: { id: other.id } })).not.toBeNull();
  });
});
