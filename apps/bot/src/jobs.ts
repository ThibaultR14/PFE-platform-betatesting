import type { PrismaClient } from "@microbeta/db";
import type { JobHandlers, JobSender } from "@microbeta/jobs";
import { sendFallbackEmail } from "./email/send-fallback-email";
import type { EmailSender } from "./email/sender";
import type { DmSender } from "./messaging";
import { schedulerTick } from "./microtest/scheduler-tick";
import { sendMicroTest } from "./microtest/send-microtest";
import { sendReply } from "./question/send-reply";
import { reminderTick } from "./reminder/reminder-tick";
import { sendReminder } from "./reminder/send-reminder";
import { sendWelcome } from "./welcome/send-welcome";

export interface JobDeps {
  prisma: PrismaClient;
  /** `null` quand Discord n'est pas configuré : les tâches qui écrivent aux testeurs échouent. */
  dm: DmSender | null;
  /**
   * Pour placer des tâches depuis une tâche (le scheduler place les `send-microtest`, un message
   * privé refusé place `fallback-email`).
   */
  jobs: JobSender;
  /** `null` quand Resend n'est pas configuré : la tâche `fallback-email` échoue. */
  email: EmailSender | null;
  webUrl: string | null;
  testerLinkSecret: string | null;
}

export function createJobHandlers({
  prisma,
  dm,
  jobs,
  email,
  webUrl,
  testerLinkSecret,
}: JobDeps): JobHandlers {
  return {
    "send-welcome": async ({ testerId }, { jobId }) => {
      const outcome = await sendWelcome(
        { prisma, dm: requireDm(dm, "accueil"), jobs, webUrl },
        testerId,
      );
      console.log(`[jobs] send-welcome ${jobId} (testeur ${testerId}) : ${outcome}`);
    },
    "send-microtest": async ({ assignmentId }, { jobId }) => {
      const outcome = await sendMicroTest(
        { prisma, dm: requireDm(dm, "micro-test"), jobs, webUrl, testerLinkSecret },
        assignmentId,
      );
      console.log(`[jobs] send-microtest ${jobId} (assignment ${assignmentId}) : ${outcome}`);
    },
    reminder: async ({ assignmentId, reminderNumber }, { jobId }) => {
      const outcome = await sendReminder(
        { prisma, dm: requireDm(dm, "relance"), jobs, webUrl, testerLinkSecret },
        { assignmentId, reminderNumber },
      );
      console.log(
        `[jobs] reminder ${jobId} (assignment ${assignmentId}, relance ${reminderNumber}) : ${outcome}`,
      );
    },
    reply: async ({ testerQuestionId }, { jobId }) => {
      const outcome = await sendReply(
        { prisma, dm: requireDm(dm, "réponse du porteur"), jobs },
        testerQuestionId,
      );
      console.log(`[jobs] reply ${jobId} (question ${testerQuestionId}) : ${outcome}`);
    },
    "fallback-email": async ({ testerId }, { jobId }) => {
      if (!email) {
        throw new Error(
          "Resend n'est pas configuré (RESEND_API_KEY, EMAIL_FROM) : email de secours non envoyé.",
        );
      }
      const outcome = await sendFallbackEmail(
        { prisma, email, webUrl, testerLinkSecret },
        testerId,
        { jobId },
      );
      console.log(`[jobs] fallback-email ${jobId} (testeur ${testerId}) : ${outcome}`);
    },
    "scheduler-tick": async () => {
      // Sans Discord, les envois ne peuvent pas aboutir : inutile de remplir la file.
      if (!dm) return;
      const { skipped, due, enqueued } = await schedulerTick({ prisma, jobs });
      // Silencieux quand il n'y a rien à faire : il tourne chaque minute.
      if (skipped > 0) {
        console.log(`[jobs] scheduler-tick : ${skipped} micro-test(s) archivé(s) passé(s).`);
      }
      if (due > 0) {
        console.log(
          `[jobs] scheduler-tick : ${due} micro-test(s) à envoyer, ${enqueued} placé(s).`,
        );
      }
      const reminders = await reminderTick({ prisma, jobs });
      if (reminders.due > 0) {
        console.log(
          `[jobs] scheduler-tick : ${reminders.due} relance(s) due(s), ${reminders.enqueued} placée(s).`,
        );
      }
      if (reminders.inactive > 0) {
        console.log(
          `[jobs] scheduler-tick : ${reminders.inactive} testeur(s) passé(s) inactif(s) après deux relances.`,
        );
      }
    },
  };
}

/** Échec plutôt que réussite silencieuse : la tâche reste visible et sera réessayée. */
function requireDm(dm: DmSender | null, what: string): DmSender {
  if (!dm) {
    throw new Error(`Discord n'est pas configuré (variables DISCORD_*) : ${what} non envoyé.`);
  }
  return dm;
}
