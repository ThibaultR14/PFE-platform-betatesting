import type { PrismaClient, TesterChannel } from "@microbeta/db";
import type { JobHandlers, JobSender } from "@microbeta/jobs";
import { canLink } from "./email/links";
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
  /** `null` quand Discord n'est pas configuré : les tâches qui y écrivent échouent. */
  dm: DmSender | null;
  /**
   * Pour placer des tâches depuis une tâche (le scheduler place les `send-microtest`, un message
   * privé refusé place `fallback-email`).
   */
  jobs: JobSender;
  /** `null` quand Resend n'est pas configuré : les tâches qui écrivent par email échouent. */
  email: EmailSender | null;
  webUrl: string | null;
  testerLinkSecret: string | null;
}

/**
 * Canaux utilisables avec cette configuration. L'email a aussi besoin des liens vers le site : le
 * testeur n'a pas d'autre moyen de répondre.
 */
function availableChannels({ dm, email, ...links }: JobDeps): TesterChannel[] {
  const channels: TesterChannel[] = [];
  if (dm) channels.push("DISCORD");
  if (email && canLink(links)) channels.push("EMAIL");
  return channels;
}

export function createJobHandlers(config: JobDeps): JobHandlers {
  const { prisma, jobs, webUrl, testerLinkSecret } = config;
  const channels = availableChannels(config);
  const deps = {
    prisma,
    jobs,
    webUrl,
    testerLinkSecret,
    dm: config.dm ?? discordNotConfigured,
    email: config.email ?? emailNotConfigured,
  };
  return {
    "send-welcome": async ({ testerId }, { jobId }) => {
      const outcome = await sendWelcome(deps, testerId);
      console.log(`[jobs] send-welcome ${jobId} (testeur ${testerId}) : ${outcome}`);
    },
    "send-microtest": async ({ assignmentId }, { jobId }) => {
      const outcome = await sendMicroTest(deps, assignmentId);
      console.log(`[jobs] send-microtest ${jobId} (assignment ${assignmentId}) : ${outcome}`);
    },
    reminder: async ({ assignmentId, reminderNumber }, { jobId }) => {
      const outcome = await sendReminder(deps, { assignmentId, reminderNumber });
      console.log(
        `[jobs] reminder ${jobId} (assignment ${assignmentId}, relance ${reminderNumber}) : ${outcome}`,
      );
    },
    reply: async ({ testerQuestionId }, { jobId }) => {
      const outcome = await sendReply(deps, testerQuestionId);
      console.log(`[jobs] reply ${jobId} (question ${testerQuestionId}) : ${outcome}`);
    },
    "fallback-email": async ({ testerId }, { jobId }) => {
      const outcome = await sendFallbackEmail(deps, testerId, { jobId });
      console.log(`[jobs] fallback-email ${jobId} (testeur ${testerId}) : ${outcome}`);
    },
    "scheduler-tick": async () => {
      if (channels.length === 0) return;
      const { skipped, due, enqueued } = await schedulerTick({ prisma, jobs, channels });
      // Silencieux quand il n'y a rien à faire : il tourne chaque minute.
      if (skipped > 0) {
        console.log(`[jobs] scheduler-tick : ${skipped} micro-test(s) archivé(s) passé(s).`);
      }
      if (due > 0) {
        console.log(
          `[jobs] scheduler-tick : ${due} micro-test(s) à envoyer, ${enqueued} placé(s).`,
        );
      }
      const reminders = await reminderTick({ prisma, jobs, channels });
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

/*
 * Canal pas configuré : un envoi échoue plutôt que de réussir en silence. La tâche reste visible,
 * l'échec est journalisé, et elle sera réessayée.
 */
const discordNotConfigured: DmSender = {
  async send() {
    throw new Error("Discord n'est pas configuré (variables DISCORD_*) : message non envoyé.");
  },
};
const emailNotConfigured: EmailSender = {
  async send() {
    throw new Error("Resend n'est pas configuré (RESEND_API_KEY, EMAIL_FROM) : email non envoyé.");
  },
};
