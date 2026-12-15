import {
  PENDING_ASSIGNMENT_STATUS,
  type NextNowDecision,
  type NextNowMicroTest,
} from "@microbeta/core";
import { lookupNextNow, type PrismaClient, type TesterStatus } from "@microbeta/db";
import { enqueue, type JobSender } from "@microbeta/jobs";

export interface NextNowDeps {
  prisma: PrismaClient;
  jobs: JobSender;
}

/** Ce que `/suivant` a fait : la décision de `core.nextNowDecision`, `send` devenu `sent`. */
export type NextNowOutcome =
  { kind: "sent" } | Exclude<NextNowDecision<NextNowMicroTest>, { kind: "send" }>;

/**
 * Résultat de `/suivant` :
 * - `decided` : la règle a été appliquée (`outcome`), avec de quoi l'expliquer au testeur ;
 * - `notYou` : la personne qui demande n'est pas ce testeur ;
 * - `unknownTester` : le testeur n'existe plus (données supprimées).
 */
export type NextNowResult =
  | {
      status: "decided";
      outcome: NextNowOutcome;
      testerStatus: TesterStatus;
      campaignName: string;
      ownerName: string;
    }
  | { status: "notYou" }
  | { status: "unknownTester" };

/**
 * `/suivant` (#105) : envoie tout de suite le micro-test suivant du testeur, sans attendre le délai
 * entre deux micro-tests. La règle est `core.nextNowDecision` (`lookupNextNow`, partagé avec le site).
 *
 * Pour l'envoyer, l'assignment est avancé à `now` par une mise à jour conditionnelle (encore
 * planifié, pas encore à échéance), puis `send-microtest` est placée avec la clé du scheduler :
 * deux `/suivant` (ou un `/suivant` et un tick) ne créent qu'une tâche, et la tâche revérifie
 * `core.isDue`. Si la tâche ne peut pas être placée, l'assignment est déjà à échéance : le
 * scheduler le prendra au tick suivant.
 */
export async function sendNextNow(
  { prisma, jobs }: NextNowDeps,
  testerId: string,
  discordUserId: string,
  now: Date = new Date(),
): Promise<NextNowResult> {
  const lookup = await lookupNextNow(prisma, testerId, { discordUserId }, now);
  if (lookup.status !== "decided") return lookup;
  const { decision, ...described } = lookup;
  if (decision.kind !== "send") return { ...described, outcome: decision };

  await prisma.assignment.updateMany({
    where: {
      id: decision.assignmentId,
      status: PENDING_ASSIGNMENT_STATUS,
      scheduledAt: { gt: now },
    },
    data: { scheduledAt: now },
  });
  await enqueue(jobs, "send-microtest", { assignmentId: decision.assignmentId });
  return { ...described, outcome: { kind: "sent" } };
}
