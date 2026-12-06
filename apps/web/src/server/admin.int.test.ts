import { createPrismaClient, Prisma } from "@microbeta/db";
import { SEED_COUNTS, seed } from "@microbeta/db/seed";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminTotals, aiCostsByMonth, isAdmin, recentFailedSends } from "./admin";

// Ce fichier recrée les données de démo (le seed vide la base de test) : les fichiers
// d'intégration tournent un par un (`fileParallelism: false`).
const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const NOW = new Date("2026-12-06T12:00:00Z");

beforeAll(async () => {
  await seed(prisma, NOW);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("totaux du seed", () => {
  it("correspondent aux lignes AiUsage du seed", async () => {
    const rows = await prisma.aiUsage.findMany();
    expect(rows).toHaveLength(SEED_COUNTS.aiUsage);
    const expected = rows.reduce((sum, r) => sum.plus(r.costUsd), new Prisma.Decimal(0));

    const totals = await adminTotals(NOW);
    expect(totals.calls).toBe(SEED_COUNTS.aiUsage);
    expect(totals.costUsd.toString()).toBe(expected.toString());
    expect(totals.costUsd.toString()).toBe("0.11271");
    expect(totals.monthCostUsd.toString()).toBe("0.11271");
  });

  it("par mois et par porteur, les mêmes totaux", async () => {
    const months = await aiCostsByMonth();
    expect(months).toHaveLength(1);
    const [month] = months;
    expect(month).toMatchObject({ month: "2026-12", calls: 3, operations: 3 });
    expect(month!.costUsd.toString()).toBe("0.11271");
    expect(month!.owners).toHaveLength(1);
    expect(month!.owners[0]).toMatchObject({
      ownerName: "Léa (porteuse démo)",
      plan: "PRO",
      calls: 3,
      inputTokens: 3100 + 8200 + 2900,
      outputTokens: 9800 + 4600 + 10200,
    });
  });

  it("un envoi échoué, sans donnée du testeur", async () => {
    const totals = await adminTotals(NOW);
    expect(totals.failedSends).toBe(1);
    const failed = await recentFailedSends();
    expect(failed).toHaveLength(1);
    expect(failed[0]).toMatchObject({
      kind: "MICROTEST",
      campaignName: "Appli de covoiturage étudiant",
      ownerName: "Léa (porteuse démo)",
    });
    expect(failed[0]).not.toHaveProperty("tester");
  });
});

describe("regroupement", () => {
  it("par mois à l'heure de Paris, porteurs du plus coûteux au moins coûteux, opérations distinctes", async () => {
    const [lea] = await prisma.user.findMany({ where: { discordId: "100000000000000001" } });
    const bob = await prisma.user.create({
      data: { discordId: `admin-bob-${Date.now()}`, name: "Bob" },
    });
    const usage = (
      userId: string,
      costUsd: string,
      createdAt: Date,
      operationId: string | null = null,
    ) => ({
      userId,
      kind: "GENERATE" as const,
      operationId,
      model: "m",
      inputTokens: 1,
      outputTokens: 1,
      costUsd,
      createdAt,
    });
    await prisma.aiUsage.createMany({
      data: [
        // 1er décembre 00:30 à Paris = 30 novembre 23:30 UTC : décembre.
        usage(bob.id, "0.200000", new Date("2026-11-30T23:30:00Z"), "op-1"),
        usage(bob.id, "0.100000", new Date("2026-12-02T10:00:00Z"), "op-1"),
        // 30 novembre 23:30 à Paris : novembre.
        usage(lea!.id, "0.050000", new Date("2026-11-30T22:30:00Z")),
      ],
    });

    const months = await aiCostsByMonth();
    expect(months.map((m) => m.month)).toEqual(["2026-12", "2026-11"]);
    const [december, november] = months;
    expect(december!.owners.map((o) => [o.ownerName, o.operations, o.calls])).toEqual([
      ["Bob", 1, 2],
      ["Léa (porteuse démo)", 3, 3],
    ]);
    expect(december!.costUsd.toString()).toBe("0.41271");
    expect(november!.costUsd.toString()).toBe("0.05");
  });
});

describe("isAdmin", () => {
  it("seulement les ids Discord de la liste blanche", async () => {
    const [lea] = await prisma.user.findMany({ where: { discordId: "100000000000000001" } });
    expect(await isAdmin(lea!.id, { ADMIN_DISCORD_IDS: "100000000000000001,42" })).toBe(true);
    expect(await isAdmin(lea!.id, { ADMIN_DISCORD_IDS: "42" })).toBe(false);
    expect(await isAdmin(lea!.id, {})).toBe(false);
    expect(await isAdmin("inconnu", { ADMIN_DISCORD_IDS: "100000000000000001" })).toBe(false);
  });
});
