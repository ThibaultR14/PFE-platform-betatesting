import {
  MAX_REMINDERS,
  OPEN_ASSIGNMENT_STATUSES,
  REMINDABLE_TESTER_STATUS,
  SENDABLE_CAMPAIGN_STATUS,
  nextReminderAction,
} from "@microbeta/core";
import type { PrismaClient, TesterChannel } from "@microbeta/db";
import { enqueue, type JobSender } from "@microbeta/jobs";

/** Assignments lus par requête : le tick les parcourt tous, page par page. */
export const REMINDER_PAGE_SIZE = 500;

export interface ReminderTickDeps {
  prisma: PrismaClient;
  /** Le `boss` pg-boss, ou un faux dans les tests. */
  jobs: JobSender;
  /** Canaux que le bot sait utiliser (#107), comme pour `schedulerTick`. */
  channels: readonly TesterChannel[];
}

export interface ReminderTickResult {
  /** Relances dues trouvées. */
  due: number;
  /** Tâches `reminder` créées (une tâche déjà en attente pour la même relance n'est pas recréée). */
  enqueued: number;
  /** Testeurs passés INACTIVE après deux relances sans réponse. */
  inactive: number;
}

/**
 * Passe « relances » de la tâche `scheduler-tick` : pour chaque micro-test envoyé et pas fini,
 * `core.nextReminderAction` dit quoi faire.
 * - `reminder1` / `reminder2` : place une tâche `reminder` (clé `reminder:<id>:<n>`, la même que
 *   « Relancer maintenant » : pas de doublon entre les deux) ;
 * - `markInactive` : le testeur passe INACTIVE, sans message (un inactif ne reçoit plus de relance).
 *
 * La requête ne garde que les testeurs relançables dans des campagnes lancées, avant leur date
 * limite. Les délais dépendent de chaque campagne et des dernières réponses : ils sont appliqués
 * par `nextReminderAction`, qui reste la règle de référence. Les assignments sont lus page par
 * page, dans l'ordre des `id`, pour que des assignments pas encore dus ne bloquent pas les autres.
 */
export async function reminderTick(
  { prisma, jobs, channels }: ReminderTickDeps,
  now: Date = new Date(),
): Promise<ReminderTickResult> {
  const result: ReminderTickResult = { due: 0, enqueued: 0, inactive: 0 };
  let cursor: string | undefined;

  for (;;) {
    const rows = await prisma.assignment.findMany({
      where: {
        status: { in: [...OPEN_ASSIGNMENT_STATUSES] },
        sentAt: { not: null },
        tester: { status: REMINDABLE_TESTER_STATUS, channel: { in: [...channels] } },
        microTest: {
          campaign: {
            status: SENDABLE_CAMPAIGN_STATUS,
            OR: [{ deadline: null }, { deadline: { gt: now } }],
          },
        },
      },
      select: {
        id: true,
        status: true,
        sentAt: true,
        reminderCount: true,
        lastReminderAt: true,
        testerId: true,
        tester: { select: { status: true } },
        microTest: {
          select: {
            campaign: {
              select: { status: true, deadline: true, reminder1Hours: true, reminder2Hours: true },
            },
          },
        },
        answers: { select: { createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { id: "asc" },
      take: REMINDER_PAGE_SIZE,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    for (const row of rows) {
      const action = nextReminderAction(
        { ...row, lastAnswerAt: row.answers[0]?.createdAt ?? null },
        row.microTest.campaign,
        now,
      );
      if (action === "reminder1" || action === "reminder2") {
        result.due += 1;
        const reminderNumber = action === "reminder1" ? 1 : 2;
        const jobId = await enqueue(jobs, "reminder", { assignmentId: row.id, reminderNumber });
        if (jobId) result.enqueued += 1;
      } else if (action === "markInactive") {
        if (await markInactive(prisma, row.testerId, row.id)) result.inactive += 1;
      }
    }

    const last = rows.at(-1);
    if (rows.length < REMINDER_PAGE_SIZE || !last) break;
    cursor = last.id;
  }
  return result;
}

/**
 * Passe le testeur INACTIVE, seulement s'il est encore actif et que son micro-test est encore
 * ouvert après deux relances : un micro-test terminé entre la lecture et l'écriture, ou une
 * reprise (qui remet le compteur à zéro), l'emporte. Renvoie vrai si le statut a changé.
 */
async function markInactive(
  prisma: PrismaClient,
  testerId: string,
  assignmentId: string,
): Promise<boolean> {
  const { count } = await prisma.tester.updateMany({
    where: {
      id: testerId,
      status: REMINDABLE_TESTER_STATUS,
      assignments: {
        some: {
          id: assignmentId,
          status: { in: [...OPEN_ASSIGNMENT_STATUSES] },
          reminderCount: { gte: MAX_REMINDERS },
        },
      },
    },
    data: { status: "INACTIVE" },
  });
  return count > 0;
}
