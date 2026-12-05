import "server-only";
import { getPrisma, type Prisma } from "@microbeta/db";
import { enqueue, type JobSender } from "@microbeta/jobs";

/*
 * Boîte de réception du porteur : questions posées par ses testeurs (`TesterQuestion`).
 * Toutes les lectures et écritures filtrent sur le porteur : il ne voit jamais les questions
 * des campagnes d'un autre.
 */

export const INBOX_STATES = ["open", "answered", "all"] as const;
export type InboxState = (typeof INBOX_STATES)[number];

const ownedBy = (ownerId: string): Prisma.TesterQuestionWhereInput => ({
  tester: { campaign: { ownerId } },
});

export async function listInbox(
  ownerId: string,
  { campaignId, state = "open" }: { campaignId?: string | null; state?: InboxState } = {},
) {
  const where: Prisma.TesterQuestionWhereInput = {
    ...ownedBy(ownerId),
    ...(campaignId ? { tester: { campaignId, campaign: { ownerId } } } : {}),
    ...(state === "open" ? { status: "OPEN" } : state === "answered" ? { status: "ANSWERED" } : {}),
  };
  const rows = await getPrisma().testerQuestion.findMany({
    where,
    select: {
      id: true,
      body: true,
      reply: true,
      repliedAt: true,
      status: true,
      createdAt: true,
      tester: {
        select: {
          displayName: true,
          status: true,
          campaign: { select: { id: true, name: true } },
        },
      },
    },
  });
  // En attente d'abord, les plus anciennes en premier ; puis répondues, les plus récentes d'abord.
  return rows.sort((a, b) => {
    if (a.status !== b.status) return a.status === "OPEN" ? -1 : 1;
    return a.status === "OPEN"
      ? a.createdAt.getTime() - b.createdAt.getTime()
      : (b.repliedAt ?? b.createdAt).getTime() - (a.repliedAt ?? a.createdAt).getTime();
  });
}

export type InboxQuestion = Awaited<ReturnType<typeof listInbox>>[number];

/** Nombre de questions en attente de réponse, pour le compteur de l'en-tête. */
export async function openQuestionCount(ownerId: string) {
  return getPrisma().testerQuestion.count({ where: { ...ownedBy(ownerId), status: "OPEN" } });
}

/** Campagnes du porteur, pour le filtre. */
export async function inboxCampaigns(ownerId: string) {
  return getPrisma().campaign.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true },
  });
}

export type ReplyOutcome = "replied" | "alreadyAnswered" | "notFound";

/**
 * Enregistre la réponse (déjà validée par `core.parseReplyInput`) et envoie la tâche `reply`.
 *
 * La mise à jour est conditionnelle (question encore `OPEN`, campagne du porteur) : seule la
 * requête qui fait passer la question en `ANSWERED` envoie la tâche, donc un double envoi du
 * formulaire n'en crée qu'une. Si la tâche ne peut pas être envoyée, la question repasse en
 * `OPEN` (et l'erreur remonte) pour que le porteur puisse réessayer.
 */
export async function replyToQuestion(
  ownerId: string,
  questionId: string,
  reply: string,
  jobs: JobSender,
  now: Date = new Date(),
): Promise<ReplyOutcome> {
  const prisma = getPrisma();
  const { count } = await prisma.testerQuestion.updateMany({
    where: { id: questionId, status: "OPEN", ...ownedBy(ownerId) },
    data: { reply, repliedAt: now, status: "ANSWERED" },
  });
  if (count === 0) {
    const existing = await prisma.testerQuestion.findFirst({
      where: { id: questionId, ...ownedBy(ownerId) },
      select: { status: true },
    });
    return existing ? "alreadyAnswered" : "notFound";
  }

  try {
    await enqueue(jobs, "reply", { testerQuestionId: questionId });
  } catch (error) {
    await prisma.testerQuestion.update({
      where: { id: questionId },
      data: { reply: null, repliedAt: null, status: "OPEN" },
    });
    throw error;
  }
  return "replied";
}
