import { createPrismaClient } from "@microbeta/db";
import { afterAll, describe, expect, it } from "vitest";
import { getOwnerCampaign, listOwnerCampaigns } from "./campaigns";
import { findOwner, upsertOwner } from "./owner";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const discordIds: string[] = [];

function uniqueDiscordId(): string {
  const id = `9${Date.now()}${Math.floor(Math.random() * 1_000_000)}`;
  discordIds.push(id);
  return id;
}

async function campaignFor(ownerId: string, name: string) {
  return prisma.campaign.create({
    data: {
      ownerId,
      name,
      productDescription: "Description",
      inviteCode: `W1-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    },
  });
}

afterAll(async () => {
  await prisma.user.deleteMany({ where: { discordId: { in: discordIds } } });
  await prisma.$disconnect();
});

describe("upsertOwner", () => {
  it("crée le porteur à la première connexion, puis le met à jour sans doublon", async () => {
    const discordId = uniqueDiscordId();
    const created = await upsertOwner({
      discordId,
      name: "Léa",
      email: null,
      avatarUrl: "https://cdn.discordapp.com/embed/avatars/1.png",
    });
    expect(created).toMatchObject({ name: "Léa", email: null, plan: "FREE" });

    const updated = await upsertOwner({
      discordId,
      name: "Léa M.",
      email: "lea@example.com",
      avatarUrl: "https://cdn.discordapp.com/avatars/x/y.png?size=128",
    });
    expect(updated.id).toBe(created.id);
    expect(updated).toMatchObject({ name: "Léa M.", email: "lea@example.com" });
    expect(await prisma.user.count({ where: { discordId } })).toBe(1);
  });

  it("deux connexions simultanées ne créent qu'un porteur", async () => {
    const discordId = uniqueDiscordId();
    const fields = { discordId, name: "Tom", email: null, avatarUrl: "https://x/a.png" };
    const results = await Promise.allSettled([upsertOwner(fields), upsertOwner(fields)]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    expect(await prisma.user.count({ where: { discordId } })).toBe(1);
  });
});

describe("findOwner", () => {
  it("renvoie null pour un porteur supprimé", async () => {
    const owner = await upsertOwner({
      discordId: uniqueDiscordId(),
      name: "Supprimé",
      email: null,
      avatarUrl: "https://x/a.png",
    });
    await prisma.user.delete({ where: { id: owner.id } });
    expect(await findOwner(owner.id)).toBeNull();
  });
});

describe("garde propriétaire sur les campagnes", () => {
  it("un porteur ne voit et ne lit que ses propres campagnes", async () => {
    const fields = (name: string) => ({
      discordId: uniqueDiscordId(),
      name,
      email: null,
      avatarUrl: "https://x/a.png",
    });
    const alice = await upsertOwner(fields("Alice"));
    const bob = await upsertOwner(fields("Bob"));
    const aliceCampaign = await campaignFor(alice.id, "Campagne d'Alice");
    const bobCampaign = await campaignFor(bob.id, "Campagne de Bob");

    const aliceList = await listOwnerCampaigns(alice.id);
    expect(aliceList.map((c) => c.id)).toEqual([aliceCampaign.id]);

    expect((await getOwnerCampaign(alice.id, aliceCampaign.id))?.id).toBe(aliceCampaign.id);
    expect(await getOwnerCampaign(alice.id, bobCampaign.id)).toBeNull();
    expect(await getOwnerCampaign(bob.id, aliceCampaign.id)).toBeNull();
    expect(await getOwnerCampaign(alice.id, "id-inexistant")).toBeNull();
  });
});
