import { createPrismaClient } from "@microbeta/db";
import { seed } from "@microbeta/db/seed";
import { afterAll, describe, expect, it } from "vitest";
import { getCampaignProgress } from "./progress";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const now = new Date("2026-12-05T12:00:00Z");

afterAll(async () => {
  await prisma.$disconnect();
});

describe("getCampaignProgress (données du seed)", () => {
  it("affiche chaque statut testeur et chaque état d'envoi", async () => {
    await seed(prisma, now);
    const campaign = await prisma.campaign.findFirstOrThrow({
      where: { inviteCode: "DEMO-COVOIT" },
    });
    const progress = await getCampaignProgress(campaign.ownerId, campaign.id, now);
    expect(progress).not.toBeNull();
    if (!progress) return;

    expect(progress.microTests).toHaveLength(3);
    const byName = Object.fromEntries(
      progress.rows.map((r) => [
        r.displayName,
        [r.status, r.cells.map((c) => c.state), r.completed],
      ]),
    );
    expect(byName).toEqual({
      // Micro-test 3 envoyé il y a 24 h : la première relance (24 h) est due.
      Alice: ["ACTIVE", ["COMPLETED", "COMPLETED", "LATE"], 2],
      // Micro-test 2 commencé il y a 2 jours, pas fini.
      Bob: ["ACTIVE", ["COMPLETED", "LATE", "NONE"], 1],
      Chloé: ["INACTIVE", ["LATE", "NONE", "NONE"], 0],
      David: ["UNREACHABLE", ["SCHEDULED", "NONE", "NONE"], 0],
      Emma: ["OPTED_OUT", ["COMPLETED", "NONE", "NONE"], 1],
      // Micro-test 3 planifié pour demain.
      Farid: ["ACTIVE", ["COMPLETED", "COMPLETED", "SCHEDULED"], 2],
      // Micro-test 2 envoyé il y a 6 h : pas encore en retard.
      Gaëlle: ["ACTIVE", ["COMPLETED", "SENT", "NONE"], 1],
      Hugo: ["ACTIVE", ["COMPLETED", "COMPLETED", "COMPLETED"], 3],
    });
    // Emma (désinscrite) est exclue : 9 terminés sur 7 testeurs × 3 micro-tests.
    expect(progress.completion).toEqual({ completed: 9, expected: 21, rate: 9 / 21 });
    expect(progress.testerCounts).toEqual({ ACTIVE: 5, INACTIVE: 1, UNREACHABLE: 1, OPTED_OUT: 1 });
    expect(progress.lateCount).toBe(3);

    // Un autre porteur ne voit rien.
    expect(await getCampaignProgress("autre-porteur", campaign.id, now)).toBeNull();
  });
});
