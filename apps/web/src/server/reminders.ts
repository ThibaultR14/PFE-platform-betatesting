import "server-only";
import { OPEN_ASSIGNMENT_STATUSES, nextReminder, type NextReminder } from "@microbeta/core";
import { getPrisma } from "@microbeta/db";
import { enqueue, type JobSender } from "@microbeta/jobs";

/*
 * « Relancer maintenant » (#26) : le porteur relance un testeur depuis le tableau de bord. La
 * relance suivante (n°1 ou n°2) part tout de suite, sans attendre les délais ; le bot la traite
 * comme une relance automatique (tâche `reminder`).
 */

type Refusal = Extract<NextReminder, { ok: false }>["reason"];

export type RemindOutcome =
  { status: "sent"; name: string } | { status: Refusal; name: string } | { status: "notFound" };

/**
 * Place la tâche `reminder` de la relance suivante du micro-test en cours, après avoir revérifié
 * que le testeur appartient à une campagne du porteur et que la relance est permise
 * (`core.nextReminder`). La clé de la tâche est celle du scheduler (`reminder:<id>:<n>`) : un
 * double clic, ou une relance automatique déjà en attente, ne crée pas de seconde tâche.
 */
export async function remindTesterNow(
  ownerId: string,
  testerId: string,
  jobs: JobSender,
  now: Date = new Date(),
): Promise<RemindOutcome> {
  const tester = await getPrisma().tester.findFirst({
    where: { id: testerId, campaign: { ownerId } },
    select: {
      displayName: true,
      status: true,
      campaign: { select: { status: true, deadline: true } },
      // Un seul micro-test ouvert à la fois : le suivant n'est planifié qu'à la fin du précédent.
      assignments: {
        where: { status: { in: [...OPEN_ASSIGNMENT_STATUSES] } },
        orderBy: { sentAt: "desc" },
        take: 1,
        select: { id: true, status: true, sentAt: true, reminderCount: true },
      },
    },
  });
  if (!tester) return { status: "notFound" };

  const name = tester.displayName;
  const [open] = tester.assignments;
  if (!open) return { status: "notOpen", name };

  const allowed = nextReminder(
    { ...open, tester: { status: tester.status } },
    tester.campaign,
    now,
  );
  if (!allowed.ok) return { status: allowed.reason, name };

  await enqueue(jobs, "reminder", {
    assignmentId: open.id,
    reminderNumber: allowed.reminderNumber,
  });
  return { status: "sent", name };
}
