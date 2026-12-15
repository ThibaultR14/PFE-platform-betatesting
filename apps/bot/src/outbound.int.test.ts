import { createPrismaClient, type TesterStatus } from "@microbeta/db";
import { PermanentJobError, type JobSender } from "@microbeta/jobs";
import { HTTPError, RateLimitError } from "discord.js";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { fakeJobs } from "./fake-jobs";
import { DmRejectedError, DmUnavailableError, type DmMessage, type DmSender } from "./messaging";
import { deliverDm } from "./outbound";
import { discordTester } from "./fake-tester";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];
const message: DmMessage = { content: "Bonjour", components: [] };

const randomDigits = () => `${Date.now()}${Math.random()}`.replace(/\D/g, "").slice(0, 18);

/** Une campagne lancée et un testeur, avec ou sans email. */
async function fixture(status: TesterStatus = "ACTIVE", email: string | null = null) {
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
        status,
        email,
        consentAt: status === "INVITED" ? null : new Date(),
      },
    }),
  );
  return { tester, recipient: { testerId: tester.id, discordUserId: tester.discordUserId } };
}

const deps = (dm: DmSender, jobs: JobSender = fakeJobs().jobs) => ({ prisma, dm, jobs });

/** Faux pg-boss qui compte chaque envoi, sans dédoublonner : vérifie que `deliverDm` n'en fait qu'un. */
function countingJobs() {
  const send = vi.fn<JobSender["send"]>(async () => "job");
  return { jobs: { send } satisfies JobSender, send };
}

function failingDm(error: unknown): DmSender {
  return {
    send: vi.fn(async () => {
      throw error;
    }),
  };
}

/** Une limite de débit Discord trop longue pour être attendue (`rejectLongRateLimit`). */
function rateLimitError(): RateLimitError {
  return new RateLimitError({
    global: false,
    hash: "h",
    limit: 5,
    majorParameter: "1",
    method: "POST",
    retryAfter: 30_000,
    route: "/channels/:id/messages",
    scope: "user",
    sublimitTimeout: 0,
    timeToReset: 30_000,
    url: "https://discord.com/api/v10/channels/1/messages",
  });
}

const journal = (testerId: string) =>
  prisma.outboundMessage.findMany({ where: { testerId }, orderBy: { createdAt: "asc" } });

const statusOf = async (testerId: string) =>
  (await prisma.tester.findUniqueOrThrow({ where: { id: testerId } })).status;

afterEach(async () => {
  // Supprimer le porteur supprime ses campagnes, testeurs et journaux d'envoi.
  await prisma.user.deleteMany({ where: { id: { in: ownerIds.splice(0) } } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("deliverDm", () => {
  it("envoie le message et le journalise SENT avec les écritures de l'appelant", async () => {
    const { tester, recipient } = await fixture();
    const send = vi.fn(async () => {});

    const outcome = await deliverDm(deps({ send }), recipient, "REMINDER", message, {
      onSent: () => [
        prisma.tester.update({ where: { id: tester.id }, data: { displayName: "Alice B." } }),
      ],
    });

    expect(outcome).toBe("sent");
    expect(send).toHaveBeenCalledExactlyOnceWith(tester.discordUserId, message);
    expect(await journal(tester.id)).toMatchObject([
      { kind: "REMINDER", status: "SENT", error: null },
    ]);
    const updated = await prisma.tester.findUniqueOrThrow({ where: { id: tester.id } });
    expect(updated.displayName).toBe("Alice B.");
  });

  it("429 : journalisé FAILED et relancé pour un nouvel essai, pas un échec définitif", async () => {
    const { tester, recipient } = await fixture();
    const error = rateLimitError();
    const onSent = vi.fn(() => []);

    const delivery = deliverDm(deps(failingDm(error)), recipient, "MICROTEST", message, {
      onSent,
    });

    // L'erreur d'origine remonte à pg-boss, qui réessaiera la tâche (délai croissant).
    await expect(delivery).rejects.toBe(error);
    await expect(delivery).rejects.not.toBeInstanceOf(PermanentJobError);
    expect(onSent).not.toHaveBeenCalled();
    expect(await journal(tester.id)).toMatchObject([
      { kind: "MICROTEST", status: "FAILED", error: expect.any(String) },
    ]);
    expect(await statusOf(tester.id)).toBe("ACTIVE");
  });

  it("5xx : journalisé FAILED et relancé tel quel", async () => {
    const { tester, recipient } = await fixture();
    const error = new HTTPError(503, "Service Unavailable", "POST", "/channels/1/messages", {});

    await expect(deliverDm(deps(failingDm(error)), recipient, "REPLY", message)).rejects.toBe(
      error,
    );
    expect(await journal(tester.id)).toMatchObject([{ kind: "REPLY", status: "FAILED" }]);
  });

  it("refus de Discord (4xx) : journalisé FAILED, échec définitif de la tâche", async () => {
    const { tester, recipient } = await fixture();
    const error = new DmRejectedError(tester.discordUserId, "50035 Invalid Form Body");

    const delivery = deliverDm(deps(failingDm(error)), recipient, "WELCOME", message);

    await expect(delivery).rejects.toBeInstanceOf(PermanentJobError);
    await expect(delivery).rejects.toMatchObject({ cause: error });
    expect(await journal(tester.id)).toMatchObject([
      { kind: "WELCOME", status: "FAILED", error: expect.stringContaining("50035") },
    ]);
    expect(await statusOf(tester.id)).toBe("ACTIVE");
  });

  it("messages privés fermés : FAILED, et le testeur actif devient injoignable", async () => {
    const { tester, recipient } = await fixture();
    const error = new DmUnavailableError(tester.discordUserId, "50007 Cannot send messages");

    const outcome = await deliverDm(deps(failingDm(error)), recipient, "REMINDER", message);

    expect(outcome).toBe("unreachable");
    expect(await journal(tester.id)).toMatchObject([
      { kind: "REMINDER", status: "FAILED", error: expect.stringContaining("50007") },
    ]);
    expect(await statusOf(tester.id)).toBe("UNREACHABLE");
  });

  it.each<TesterStatus>(["INVITED", "PAUSED"])(
    "messages privés fermés : le statut %s ne change pas",
    async (status) => {
      const { tester, recipient } = await fixture(status);
      const error = new DmUnavailableError(tester.discordUserId, "50007");

      await deliverDm(deps(failingDm(error)), recipient, "MICROTEST", message);

      expect(await statusOf(tester.id)).toBe(status);
    },
  );

  it("retry: false : l'échec est journalisé et renvoyé au lieu d'être relancé", async () => {
    const { tester, recipient } = await fixture();

    const outcome = await deliverDm(
      deps(failingDm(rateLimitError())),
      recipient,
      "MICROTEST",
      message,
      { retry: false },
    );

    expect(outcome).toBe("failed");
    expect(await journal(tester.id)).toMatchObject([{ kind: "MICROTEST", status: "FAILED" }]);
  });
});

describe("deliverDm : testeur injoignable et email de secours (#30)", () => {
  const closed = (discordUserId: string) => new DmUnavailableError(discordUserId, "50007");

  it("50007 : UNREACHABLE et une seule tâche fallback-email, même avec plusieurs refus", async () => {
    const { tester, recipient } = await fixture("ACTIVE", "alice@example.com");
    const { jobs, send } = countingJobs();
    const dm = failingDm(closed(tester.discordUserId));

    // Deux envois refusés en même temps (micro-test et réponse du porteur), puis un troisième.
    const outcomes = await Promise.all([
      deliverDm(deps(dm, jobs), recipient, "MICROTEST", message),
      deliverDm(deps(dm, jobs), recipient, "REPLY", message),
    ]);
    outcomes.push(await deliverDm(deps(dm, jobs), recipient, "REPLY", message));

    expect(outcomes).toEqual(["unreachable", "unreachable", "unreachable"]);
    expect(await statusOf(tester.id)).toBe("UNREACHABLE");
    expect(send).toHaveBeenCalledExactlyOnceWith(
      "fallback-email",
      { testerId: tester.id },
      { singletonKey: `fallback-email:${tester.id}` },
    );
    expect(await journal(tester.id)).toHaveLength(3);
  });

  it("sans email : seulement le statut, aucune tâche", async () => {
    const { tester, recipient } = await fixture("ACTIVE", null);
    const { jobs, send } = countingJobs();

    const outcome = await deliverDm(
      deps(failingDm(closed(tester.discordUserId)), jobs),
      recipient,
      "MICROTEST",
      message,
    );

    expect(outcome).toBe("unreachable");
    expect(await statusOf(tester.id)).toBe("UNREACHABLE");
    expect(send).not.toHaveBeenCalled();
  });

  it.each<TesterStatus>(["INVITED", "PAUSED", "UNREACHABLE"])(
    "testeur %s : pas de passage, donc pas d'email",
    async (status) => {
      const { tester, recipient } = await fixture(status, "alice@example.com");
      const { jobs, send } = countingJobs();

      await deliverDm(
        deps(failingDm(closed(tester.discordUserId)), jobs),
        recipient,
        "REPLY",
        message,
      );

      expect(await statusOf(tester.id)).toBe(status);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it("la tâche ne part pas : le testeur repasse ACTIVE et l'erreur remonte", async () => {
    const { tester, recipient } = await fixture("ACTIVE", "alice@example.com");
    const boom = new Error("pg-boss indisponible");
    const jobs: JobSender = {
      send: async () => {
        throw boom;
      },
    };

    await expect(
      deliverDm(
        deps(failingDm(closed(tester.discordUserId)), jobs),
        recipient,
        "MICROTEST",
        message,
      ),
    ).rejects.toBe(boom);

    // La tâche d'envoi sera réessayée par pg-boss et refera le passage.
    expect(await statusOf(tester.id)).toBe("ACTIVE");
    expect(await journal(tester.id)).toMatchObject([{ kind: "MICROTEST", status: "FAILED" }]);
  });
});
