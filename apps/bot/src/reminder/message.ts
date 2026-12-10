import type { JourneyStep, ReminderNumber } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import type { DmMessage } from "../messaging";
import {
  DISCORD_MESSAGE_MAX,
  buildQuestionMessage,
  cut,
  formatDelay,
  type QuestionView,
} from "../microtest/message";

/** Le titre du micro-test et le nom de la campagne sont coupés au-delà, dans la phrase de rappel. */
const NAME_MAX = 150;

export interface ReminderMessageData {
  reminderNumber: ReminderNumber;
  assignmentId: string;
  title: string;
  campaignName: string;
  /** Rang du micro-test dans la campagne (`core.microTestStep`), `null` s'il est archivé. */
  step: JourneyStep | null;
  /** La question en cours (la première sans réponse), son numéro et le nombre de questions. */
  question: QuestionView;
  number: number;
  count: number;
  /** URL signée de la page web testeur, `null` si le lien n'est pas configuré. */
  webLink: string | null;
  /** Relance 2 : heures avant le passage en inactif, annoncées au testeur. */
  hoursBeforeInactive: number;
}

/**
 * Message privé d'une relance : une phrase de rappel (la 2e annonce l'arrêt des envois), puis la
 * question en cours avec ses boutons de réponse et le lien web, comme une question suivante.
 */
export function buildReminderMessage(data: ReminderMessageData): DmMessage {
  const title = cut(data.title.trim(), NAME_MAX);
  const names = {
    label: data.step
      ? t("bot.reminder.labelStep", { title, ...data.step })
      : t("bot.reminder.label", { title }),
    campaignName: cut(data.campaignName.trim(), NAME_MAX),
  };
  const header =
    data.reminderNumber === 1
      ? t("bot.reminder.first", names)
      : t("bot.reminder.second", { ...names, delay: formatDelay(data.hoursBeforeInactive) });

  const question = buildQuestionMessage({
    assignmentId: data.assignmentId,
    question: data.question,
    number: data.number,
    count: data.count,
    webLink: data.webLink,
    webHint: true,
  });
  return {
    content: cut(`${header}\n\n${question.content}`, DISCORD_MESSAGE_MAX),
    components: question.components,
  };
}
