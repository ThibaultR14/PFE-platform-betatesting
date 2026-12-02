import { createPrismaClient } from "@microbeta/db";
import { isInviteCode } from "@microbeta/core";
import { afterAll, describe, expect, it, vi } from "vitest";
import { INVITE_CODE_ATTEMPTS, createCampaign, listOwnerCampaigns } from "./campaigns";
import { upsertOwner } from "./owner";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function newOwner() {
  const owner = await upsertOwner({
    discordId: `8${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  return owner;
}

const INPUT = {
  name: "Appli de covoiturage",
  productDescription: "Une appli de covoiturage entre étudiants.",
  productUrl: "https://covoit.example",
  deadline: new Date("2027-01-31T22:59:59Z"),
  welcomeMessage: null,
};

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("createCampaign", () => {
  it("crée une campagne en brouillon, avec un code d'invitation, visible dans la liste", async () => {
    const owner = await newOwner();
    const created = await createCampaign(owner.id, INPUT);

    expect(created.status).toBe("DRAFT");
    expect(isInviteCode(created.inviteCode)).toBe(true);

    const stored = await prisma.campaign.findUniqueOrThrow({ where: { id: created.id } });
    expect(stored).toMatchObject({ ...INPUT, ownerId: owner.id, status: "DRAFT" });

    expect(await listOwnerCampaigns(owner.id)).toEqual([
      expect.objectContaining({ id: created.id, status: "DRAFT", testerCount: 0 }),
    ]);
  });

  it("tire un autre code si le premier existe déjà", async () => {
    const owner = await newOwner();
    const first = await createCampaign(owner.id, INPUT);
    const codes = vi.fn().mockReturnValueOnce(first.inviteCode).mockReturnValueOnce("ZZZZ-2222");

    // Le code « ZZZZ-2222 » peut exister d'un run précédent : on le libère d'abord.
    await prisma.campaign.deleteMany({ where: { inviteCode: "ZZZZ-2222" } });
    const second = await createCampaign(owner.id, INPUT, codes);

    expect(codes).toHaveBeenCalledTimes(2);
    expect(second.inviteCode).toBe("ZZZZ-2222");
  });

  it(`abandonne après ${INVITE_CODE_ATTEMPTS} collisions`, async () => {
    const owner = await newOwner();
    const first = await createCampaign(owner.id, INPUT);
    const codes = vi.fn(() => first.inviteCode);

    await expect(createCampaign(owner.id, INPUT, codes)).rejects.toThrow();
    expect(codes).toHaveBeenCalledTimes(INVITE_CODE_ATTEMPTS);
  });

  it("compte les testeurs de chaque campagne", async () => {
    const owner = await newOwner();
    const campaign = await createCampaign(owner.id, INPUT);
    await prisma.tester.createMany({
      data: ["1", "2"].map((n) => ({
        campaignId: campaign.id,
        discordUserId: `7000${n}`,
        displayName: `Testeur ${n}`,
        source: "INVITE_LINK" as const,
      })),
    });

    const [summary] = await listOwnerCampaigns(owner.id);
    expect(summary?.testerCount).toBe(2);
  });
});
