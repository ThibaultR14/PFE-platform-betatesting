import type { JoinSession } from "@microbeta/core";
import { createPrismaClient } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import { afterAll, describe, expect, it } from "vitest";
import { createCampaign } from "./campaigns";
import { DiscordApiError, FakeDiscordApi, type DiscordApi } from "./discord-oauth";
import { acceptInvitation, getInvitation } from "./invitation";
import { addMicroTest } from "./microtests";
import { upsertOwner } from "./owner";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];

async function setup(status: "DRAFT" | "ACTIVE" | "PAUSED" | "DONE" = "ACTIVE") {
  const owner = await upsertOwner({
    discordId: `8${Date.now()}${Math.floor(Math.random() * 1_000_000)}`,
    name: "Léa",
    email: null,
    avatarUrl: "https://x/a.png",
  });
  ownerIds.push(owner.id);
  const campaign = await createCampaign(owner.id, {
    name: "Covoit",
    productDescription: "Une appli de covoiturage entre étudiants.",
    productUrl: null,
    deadline: null,
    welcomeMessage: null,
  });
  await addMicroTest(owner.id, campaign.id, {
    title: "A",
    instructions: null,
    estimatedMinutes: 4,
  });
  await prisma.campaign.update({ where: { id: campaign.id }, data: { status } });
  return { owner, campaign };
}

const session = (
  inviteCode: string,
  discordUserId = `9${Date.now()}${Math.random()}`,
): JoinSession => ({
  discordUserId,
  displayName: "Alice",
  accessToken: "jeton",
  inviteCode,
});

/** Faux pg-boss qui garde les tâches envoyées. */
function recordingJobs() {
  const sent: { name: string; data: object }[] = [];
  const jobs: JobSender = {
    async send(name, data) {
      sent.push({ name, data });
      return "job-id";
    },
  };
  return { jobs, sent };
}

/** Discord simulé qui compte les ajouts au serveur commun. */
function countingDiscord(fail = false) {
  const added: string[] = [];
  const discord: DiscordApi = Object.assign(new FakeDiscordApi(), {
    async addToHub(userId: string) {
      if (fail) throw new DiscordApiError("guilds/members : 403");
      added.push(userId);
    },
  });
  return { discord, added };
}

const testers = (campaignId: string) => prisma.tester.findMany({ where: { campaignId } });

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ownerIds } } });
  await prisma.$disconnect();
});

describe("acceptInvitation", () => {
  it("ajoute au serveur, crée le testeur en INVITED sans accord, et lance l'accueil", async () => {
    const { campaign } = await setup();
    const { jobs, sent } = recordingJobs();
    const { discord, added } = countingDiscord();
    const s = session(campaign.inviteCode);

    expect(
      await acceptInvitation({ inviteCode: campaign.inviteCode, session: s, discord, jobs }),
    ).toEqual({
      status: "joined",
    });

    const [tester] = await testers(campaign.id);
    expect(tester).toMatchObject({
      discordUserId: s.discordUserId,
      displayName: "Alice",
      source: "INVITE_LINK",
      status: "INVITED",
      consentAt: null,
    });
    expect(added).toEqual([s.discordUserId]);
    expect(sent).toEqual([{ name: "send-welcome", data: { testerId: tester!.id } }]);
    // Rien d'autre n'est planifié avant l'accord donné dans Discord.
    expect(await prisma.assignment.count({ where: { testerId: tester!.id } })).toBe(0);
  });

  it("enregistre l'email facultatif, sans les espaces ; sans email, il reste vide", async () => {
    const { campaign } = await setup();
    const { jobs } = recordingJobs();
    const { discord } = countingDiscord();
    const withEmail = session(campaign.inviteCode);
    const withoutEmail = session(campaign.inviteCode);

    expect(
      await acceptInvitation({
        inviteCode: campaign.inviteCode,
        session: withEmail,
        discord,
        jobs,
        email: "  alice@exemple.fr ",
      }),
    ).toEqual({ status: "joined" });
    expect(
      await acceptInvitation({
        inviteCode: campaign.inviteCode,
        session: withoutEmail,
        discord,
        jobs,
        email: "",
      }),
    ).toEqual({ status: "joined" });

    const byDiscord = new Map((await testers(campaign.id)).map((x) => [x.discordUserId, x.email]));
    expect(byDiscord.get(withEmail.discordUserId)).toBe("alice@exemple.fr");
    expect(byDiscord.get(withoutEmail.discordUserId)).toBeNull();
  });

  it("email invalide : rien n'est fait (ni serveur commun, ni testeur, ni accueil)", async () => {
    const { campaign } = await setup();
    const { jobs, sent } = recordingJobs();
    const { discord, added } = countingDiscord();
    const s = session(campaign.inviteCode);
    const accept = (email: string) =>
      acceptInvitation({ inviteCode: campaign.inviteCode, session: s, discord, jobs, email });

    expect(await accept("alice@exemple")).toEqual({ status: "invalidEmail", error: "invalid" });
    expect(await accept(`${"a".repeat(250)}@exemple.fr`)).toEqual({
      status: "invalidEmail",
      error: "tooLong",
    });
    expect(await testers(campaign.id)).toHaveLength(0);
    expect(added).toEqual([]);
    expect(sent).toEqual([]);

    // La même session sert encore : le testeur corrige et s'inscrit.
    expect(await accept("alice@exemple.fr")).toEqual({ status: "joined" });
    expect((await testers(campaign.id))[0]?.email).toBe("alice@exemple.fr");
  });

  it("un testeur déjà inscrit garde son email", async () => {
    const { campaign } = await setup();
    const { jobs } = recordingJobs();
    const { discord } = countingDiscord();
    const s = session(campaign.inviteCode);
    const accept = (email: string) =>
      acceptInvitation({ inviteCode: campaign.inviteCode, session: s, discord, jobs, email });

    await accept("alice@exemple.fr");
    expect(await accept("autre@exemple.fr")).toEqual({ status: "alreadyJoined" });
    expect((await testers(campaign.id))[0]?.email).toBe("alice@exemple.fr");
  });

  it("un même compte Discord ne crée pas deux testeurs, même en double clic", async () => {
    const { campaign } = await setup();
    const { jobs } = recordingJobs();
    const { discord } = countingDiscord();
    const s = session(campaign.inviteCode);
    const accept = () =>
      acceptInvitation({ inviteCode: campaign.inviteCode, session: s, discord, jobs });

    const results = await Promise.all([accept(), accept()]);
    expect(results.map((r) => r.status).sort()).toEqual(["alreadyJoined", "joined"]);
    expect(await accept()).toEqual({ status: "alreadyJoined" });
    expect(await testers(campaign.id)).toHaveLength(1);
  });

  it.each(["DRAFT", "PAUSED", "DONE"] as const)(
    "campagne %s : rien n'est créé",
    async (campaignStatus) => {
      const { campaign } = await setup(campaignStatus);
      const { jobs, sent } = recordingJobs();
      const { discord, added } = countingDiscord();
      expect(
        await acceptInvitation({
          inviteCode: campaign.inviteCode,
          session: session(campaign.inviteCode),
          discord,
          jobs,
        }),
      ).toEqual({ status: "closed", campaignStatus });
      expect(await testers(campaign.id)).toHaveLength(0);
      expect(added).toEqual([]);
      expect(sent).toEqual([]);
    },
  );

  it("ne réinscrit pas un testeur désinscrit", async () => {
    const { campaign } = await setup();
    const s = session(campaign.inviteCode);
    await prisma.tester.create({
      data: {
        campaignId: campaign.id,
        discordUserId: s.discordUserId,
        displayName: "Alice",
        source: "INVITE_LINK",
        status: "OPTED_OUT",
      },
    });
    const { jobs, sent } = recordingJobs();
    expect(
      await acceptInvitation({
        inviteCode: campaign.inviteCode,
        session: s,
        discord: countingDiscord().discord,
        jobs,
      }),
    ).toEqual({ status: "optedOut" });
    expect((await testers(campaign.id))[0]?.status).toBe("OPTED_OUT");
    expect(sent).toEqual([]);
  });

  it("n'inscrit pas si l'ajout au serveur commun échoue", async () => {
    const { campaign } = await setup();
    const { jobs, sent } = recordingJobs();
    expect(
      await acceptInvitation({
        inviteCode: campaign.inviteCode,
        session: session(campaign.inviteCode),
        discord: countingDiscord(true).discord,
        jobs,
      }),
    ).toEqual({ status: "hubFailed" });
    expect(await testers(campaign.id)).toHaveLength(0);
    expect(sent).toEqual([]);
  });

  it("refuse une session prise sur une autre campagne, ou un code inconnu", async () => {
    const { campaign } = await setup();
    const { jobs } = recordingJobs();
    const { discord } = countingDiscord();
    expect(
      await acceptInvitation({
        inviteCode: campaign.inviteCode,
        session: session("AUTRE234"),
        discord,
        jobs,
      }),
    ).toEqual({ status: "sessionMismatch" });
    expect(
      await acceptInvitation({
        inviteCode: "ZZZZ2345",
        session: session("ZZZZ2345"),
        discord,
        jobs,
      }),
    ).toEqual({ status: "notFound" });
    expect(await testers(campaign.id)).toHaveLength(0);
  });
});

describe("getInvitation", () => {
  it("montre la campagne, le porteur et la durée, sans rien de privé", async () => {
    const { campaign } = await setup();
    const invitation = await getInvitation(campaign.inviteCode);
    expect(invitation).toMatchObject({
      name: "Covoit",
      status: "ACTIVE",
      ownerName: "Léa",
      duration: { count: 1, totalMinutes: 4 },
    });
    expect(invitation).not.toHaveProperty("inviteCode");
    expect(await getInvitation("ZZZZ2345")).toBeNull();
  });
});
