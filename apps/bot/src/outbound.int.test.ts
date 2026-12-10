import { createPrismaClient, type TesterStatus } from "@microbeta/db";
import { PermanentJobError } from "@microbeta/jobs";
import { HTTPError, RateLimitError } from "discord.js";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { DmRejectedError, DmUnavailableError, type DmMessage, type DmSender } from "./messaging";
import { deliverDm } from "./outbound";

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
const ownerIds: string[] = [];
const message: DmMessage = { content: "Bonjour", components: [] };

const randomDigits = () => `${Date.now()}${Math.random()}`.replace(/\D/g, "").slice(0, 18);

/** Une campagne lancée et un testeur. */
async function fixture(status: TesterStatus = "ACTIVE") {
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
  const tester = await prisma.tester.create({
    data: {
      campaignId: campaign.id,
      discordUserId: randomDigits(),
      displayName: "Alice",
      source: "INVITE_LINK",
      status,
      consentAt: status === "INVITED" ? null : new Date(),
    },
  });
  return { tester, recipient: { testerId: tester.id, discordUserId: tester.discordUserId } };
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

    const outcome = await deliverDm({ prisma, dm: { send } }, recipient, "REMINDER", message, {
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

    const delivery = deliverDm({ prisma, dm: failingDm(error) }, recipient, "MICROTEST", message, {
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

    await expect(
      deliverDm({ prisma, dm: failingDm(error) }, recipient, "REPLY", message),
    ).rejects.toBe(error);
    expect(await journal(tester.id)).toMatchObject([{ kind: "REPLY", status: "FAILED" }]);
  });

  it("refus de Discord (4xx) : journalisé FAILED, échec définitif de la tâche", async () => {
    const { tester, recipient } = await fixture();
    const error = new DmRejectedError(tester.discordUserId, "50035 Invalid Form Body");

    const delivery = deliverDm({ prisma, dm: failingDm(error) }, recipient, "WELCOME", message);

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

    const outcome = await deliverDm(
      { prisma, dm: failingDm(error) },
      recipient,
      "REMINDER",
      message,
    );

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

      await deliverDm({ prisma, dm: failingDm(error) }, recipient, "MICROTEST", message);

      expect(await statusOf(tester.id)).toBe(status);
    },
  );

  it("retry: false : l'échec est journalisé et renvoyé au lieu d'être relancé", async () => {
    const { tester, recipient } = await fixture();

    const outcome = await deliverDm(
      { prisma, dm: failingDm(rateLimitError()) },
      recipient,
      "MICROTEST",
      message,
      { retry: false },
    );

    expect(outcome).toBe("failed");
    expect(await journal(tester.id)).toMatchObject([{ kind: "MICROTEST", status: "FAILED" }]);
  });
});
