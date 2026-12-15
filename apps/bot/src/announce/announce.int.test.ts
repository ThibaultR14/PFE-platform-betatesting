import { PLAN_LIMITS } from "@microbeta/core";
import { createPrismaClient, type CampaignStatus, type TesterStatus } from "@microbeta/db";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { fakeJobs } from "../fake-jobs";
import type { DmSender } from "../messaging";
import { acceptConsent } from "../welcome/consent";
import { sendWelcome } from "../welcome/send-welcome";
import { announceableCampaigns, recordAnnouncement } from "./announce";
import { participate } from "./participate";
import { noEmail } from "../fake-email";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];
const GUILD_ID = "400000000000000001";
const CHANNEL_ID = "500000000000000001";
const MEMBER_ID = "300000000000000042";

/** Un porteur (id Discord unique) et sa campagne de deux micro-tests. */
async function fixture(options: { status?: CampaignStatus; plan?: "FREE" | "PRO" } = {}) {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const owner = await prisma.user.create({
    data: { discordId: `owner-${suffix}`, name: "Léa", plan: options.plan ?? "FREE" },
  });
  ownerIds.push(owner.id);
  const campaign = await prisma.campaign.create({
    data: {
      ownerId: owner.id,
      name: "Appli de covoiturage",
      productDescription: "Covoiturage entre étudiants",
      inviteCode: `ANNO-${suffix}`,
      status: options.status ?? "ACTIVE",
      microTests: {
        create: [
          { position: 1, title: "Inscription", estimatedMinutes: 5 },
          { position: 2, title: "Recherche", estimatedMinutes: 5 },
        ],
      },
    },
  });
  return { owner, campaign };
}

async function addTesters(campaignId: string, count: number, status: TesterStatus = "ACTIVE") {
  await prisma.tester.createMany({
    data: Array.from({ length: count }, (_, i) => ({
      campaignId,
      discordUserId: `filler-${status}-${i}-${Math.random()}`,
      displayName: `Testeur ${i}`,
      source: "INVITE_LINK" as const,
      status,
    })),
  });
}

const request = (campaignId: string, discordUserId = MEMBER_ID) => ({
  campaignId,
  discordUserId,
  displayName: "Alice",
});

afterEach(async () => {
  // Supprimer le porteur supprime ses campagnes et leurs testeurs.
  await prisma.user.deleteMany({ where: { id: { in: ownerIds.splice(0) } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("announceableCampaigns", () => {
  it("ne liste que les campagnes lancées du porteur de ce compte Discord", async () => {
    const { owner, campaign } = await fixture();
    const other = await prisma.campaign.create({
      data: {
        ownerId: owner.id,
        name: "Brouillon",
        productDescription: "Pas encore lancée",
        inviteCode: `DRAF-${campaign.id}`,
      },
    });
    const listed = await announceableCampaigns(prisma, owner.discordId);
    expect(listed).toEqual([{ id: campaign.id, name: "Appli de covoiturage" }]);
    expect(listed.map((c) => c.id)).not.toContain(other.id);
    expect(await announceableCampaigns(prisma, MEMBER_ID)).toEqual([]);
  });
});

describe("recordAnnouncement", () => {
  it("enregistre le serveur et le salon, et renvoie de quoi écrire l'annonce", async () => {
    const { owner, campaign } = await fixture();
    const announcement = await recordAnnouncement(prisma, {
      campaignId: campaign.id,
      discordUserId: owner.discordId,
      guildId: GUILD_ID,
      channelId: CHANNEL_ID,
    });
    expect(announcement).toMatchObject({
      campaignId: campaign.id,
      campaignName: "Appli de covoiturage",
      ownerName: "Léa",
      duration: { count: 2, minutesPerTest: 5 },
    });
    expect(
      await prisma.campaign.findUniqueOrThrow({
        where: { id: campaign.id },
        select: { discordGuildId: true, announceChannelId: true },
      }),
    ).toEqual({ discordGuildId: GUILD_ID, announceChannelId: CHANNEL_ID });
  });

  it("une nouvelle annonce remplace le serveur et le salon de la précédente", async () => {
    const { owner, campaign } = await fixture();
    const base = { campaignId: campaign.id, discordUserId: owner.discordId };
    await recordAnnouncement(prisma, { ...base, guildId: GUILD_ID, channelId: CHANNEL_ID });
    await recordAnnouncement(prisma, { ...base, guildId: "401", channelId: "501" });
    expect(
      await prisma.campaign.findUniqueOrThrow({
        where: { id: campaign.id },
        select: { discordGuildId: true, announceChannelId: true },
      }),
    ).toEqual({ discordGuildId: "401", announceChannelId: "501" });
  });

  it.each([
    ["un autre compte Discord que celui du porteur", "ACTIVE", false],
    ["une campagne en pause", "PAUSED", true],
    ["une campagne terminée", "DONE", true],
  ] as const)("refusée pour %s, sans rien enregistrer", async (_case, status, isOwner) => {
    const { owner, campaign } = await fixture({ status });
    const announcement = await recordAnnouncement(prisma, {
      campaignId: campaign.id,
      discordUserId: isOwner ? owner.discordId : MEMBER_ID,
      guildId: GUILD_ID,
      channelId: CHANNEL_ID,
    });
    expect(announcement).toBeNull();
    const stored = await prisma.campaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(stored.discordGuildId).toBeNull();
    expect(stored.announceChannelId).toBeNull();
  });

  it("ne crée aucun testeur : un membre qui ne clique pas ne reçoit jamais rien", async () => {
    const { owner, campaign } = await fixture();
    await recordAnnouncement(prisma, {
      campaignId: campaign.id,
      discordUserId: owner.discordId,
      guildId: GUILD_ID,
      channelId: CHANNEL_ID,
    });
    // Sans testeur, ni assignment ni message : le scheduler et les tâches n'ont personne à qui écrire.
    expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(0);
    expect(await prisma.assignment.count({ where: { tester: { campaignId: campaign.id } } })).toBe(
      0,
    );
  });
});

describe("participate", () => {
  it("crée le testeur (serveur, en attente d'accord) et place l'accueil", async () => {
    const { campaign } = await fixture();
    const { jobs, sent } = fakeJobs();
    const result = await participate({ prisma, jobs }, request(campaign.id));
    expect(result).toEqual({
      status: "joined",
      campaignName: "Appli de covoiturage",
      ownerName: "Léa",
    });
    const tester = await prisma.tester.findUniqueOrThrow({
      where: { campaignId_discordUserId: { campaignId: campaign.id, discordUserId: MEMBER_ID } },
    });
    expect(tester).toMatchObject({
      displayName: "Alice",
      source: "GUILD",
      status: "INVITED",
      consentAt: null,
    });
    expect(sent).toEqual([{ name: "send-welcome", data: { testerId: tester.id } }]);
  });

  it("de bout en bout : clic, accueil en privé, accord, premier micro-test planifié", async () => {
    const { campaign } = await fixture();
    const { jobs, sent } = fakeJobs();
    await participate({ prisma, jobs }, request(campaign.id));
    const [welcome] = sent;
    const testerId = welcome && "testerId" in welcome.data ? String(welcome.data.testerId) : "";

    const send = vi.fn<DmSender["send"]>(async () => {});
    expect(
      await sendWelcome(
        { prisma, dm: { send }, jobs, webUrl: null, testerLinkSecret: null, email: noEmail },
        testerId,
      ),
    ).toBe("sent");
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]?.[0]).toBe(MEMBER_ID);
    expect(JSON.stringify(send.mock.calls[0]?.[1].components)).toContain(`consent:${testerId}`);

    expect(await acceptConsent(prisma, testerId, MEMBER_ID)).toBe("accepted");
    const tester = await prisma.tester.findUniqueOrThrow({
      where: { id: testerId },
      include: { assignments: true },
    });
    expect(tester.status).toBe("ACTIVE");
    expect(tester.assignments).toHaveLength(1);
  });

  it("second clic avant l'accord : pas de doublon, l'accueil est replacé", async () => {
    const { campaign } = await fixture();
    await participate({ prisma, jobs: fakeJobs().jobs }, request(campaign.id));
    const { jobs, sent } = fakeJobs();
    const again = await participate({ prisma, jobs }, request(campaign.id));
    expect(again.status).toBe("alreadyInvited");
    expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(1);
    expect(sent.map((job) => job.name)).toEqual(["send-welcome"]);
  });

  it.each([
    ["ACTIVE", "alreadyJoined"],
    ["PAUSED", "alreadyJoined"],
    ["OPTED_OUT", "optedOut"],
  ] as const)("testeur déjà %s : %s, rien n'est créé ni envoyé", async (status, expected) => {
    const { campaign } = await fixture();
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: MEMBER_ID,
        displayName: "Alice",
        source: "INVITE_LINK",
        status,
      },
    });
    const { jobs, sent } = fakeJobs();
    expect((await participate({ prisma, jobs }, request(campaign.id))).status).toBe(expected);
    expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(1);
    expect(sent).toEqual([]);
  });

  it.each(["PAUSED", "DONE", "DRAFT"] as const)(
    "campagne %s : refusé, rien n'est créé",
    async (status) => {
      const { campaign } = await fixture({ status });
      const { jobs, sent } = fakeJobs();
      expect(await participate({ prisma, jobs }, request(campaign.id))).toMatchObject({
        status: "closed",
        campaignStatus: status,
      });
      expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(0);
      expect(sent).toEqual([]);
    },
  );

  it("campagne supprimée : unknownCampaign", async () => {
    const { jobs } = fakeJobs();
    expect(await participate({ prisma, jobs }, request("campagne-disparue"))).toEqual({
      status: "unknownCampaign",
    });
  });

  it("campagne complète (offre Gratuit) : refusé ; les désinscrits ne comptent pas", async () => {
    const limit = PLAN_LIMITS.FREE.testersPerCampaign;
    const { campaign } = await fixture();
    await addTesters(campaign.id, limit - 1);
    await addTesters(campaign.id, 3, "OPTED_OUT");
    const { jobs } = fakeJobs();
    expect((await participate({ prisma, jobs }, request(campaign.id, "m1"))).status).toBe("joined");
    expect((await participate({ prisma, jobs }, request(campaign.id, "m2"))).status).toBe("full");
    expect(
      await prisma.tester.count({ where: { campaignId: campaign.id, discordUserId: "m2" } }),
    ).toBe(0);
  });

  it("deux clics simultanés : un seul testeur, un seul accueil", async () => {
    const { campaign } = await fixture();
    const { jobs, sent } = fakeJobs();
    const results = await Promise.all([
      participate({ prisma, jobs }, request(campaign.id)),
      participate({ prisma, jobs }, request(campaign.id)),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["alreadyInvited", "joined"]);
    expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it("dernière place disputée par deux membres : la limite n'est pas dépassée", async () => {
    const limit = PLAN_LIMITS.FREE.testersPerCampaign;
    const { campaign } = await fixture();
    await addTesters(campaign.id, limit - 1);
    const { jobs } = fakeJobs();
    const results = await Promise.all([
      participate({ prisma, jobs }, request(campaign.id, "m1")),
      participate({ prisma, jobs }, request(campaign.id, "m2")),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["full", "joined"]);
    expect(await prisma.tester.count({ where: { campaignId: campaign.id } })).toBe(limit);
  });
});
