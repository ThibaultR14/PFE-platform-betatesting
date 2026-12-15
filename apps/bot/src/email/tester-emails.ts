import type { DurationSummary, JourneyStep, ReminderNumber } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { cut, formatDelay } from "../microtest/message";
import { PRIVACY_PATH, WELCOME_NOTE_MAX } from "../welcome/message";
import { renderEmail, type EmailBlock } from "./layout";
import type { EmailLinks } from "./links";
import type { EmailContent } from "./sender";

/*
 * Emails d'un testeur qui a choisi ce canal (#107). Les mêmes messages que dans Discord, avec les
 * mêmes options sous chacun. Seule la confirmation n'a pas d'options : rien n'est encore accepté.
 */

/** Un titre de micro-test est coupé au-delà. */
const TITLE_MAX = 150;

export interface ConfirmationEmailInput {
  campaignName: string;
  ownerName: string;
  /** Mot d'accueil écrit par le porteur. */
  welcomeMessage: string | null;
  productUrl: string | null;
  duration: DurationSummary;
  links: EmailLinks;
}

/**
 * Mail de confirmation : pour quelle campagne, combien de temps ça prend, et le lien vers la page
 * d'accord. Le nom tapé à l'inscription n'y figure pas : l'adresse n'est pas encore vérifiée, et la
 * page d'invitation ne doit pas servir à faire écrire un texte libre à quelqu'un d'autre.
 */
export function buildConfirmationEmail(input: ConfirmationEmailInput): EmailContent {
  const { campaignName, ownerName, links, duration } = input;
  const appName = t("app.name");
  const note = input.welcomeMessage?.trim();
  return renderEmail({
    subject: t("bot.email.confirmation.subject", { campaignName }),
    blocks: [
      { type: "text", text: t("bot.email.hello") },
      {
        type: "text",
        text: t("bot.email.confirmation.intro", { appName, campaignName, ownerName }),
      },
      note ? { type: "quote", text: cut(note, WELCOME_NOTE_MAX) } : null,
      duration.count === 0
        ? null
        : {
            type: "text",
            text: t(
              duration.count === 1
                ? "bot.email.confirmation.durationOne"
                : "bot.email.confirmation.durationMany",
              { count: duration.count, minutes: duration.minutesPerTest },
            ),
          },
      input.productUrl
        ? { type: "text", text: t("bot.welcome.product", { url: input.productUrl }) }
        : null,
      { type: "text", text: t("bot.email.confirmation.callToAction") },
      {
        type: "button",
        label: t("bot.email.confirmation.button"),
        url: links.participation(),
      },
      { type: "text", text: t("bot.email.confirmation.notYou") },
    ],
    footer: footer(t("bot.email.confirmation.why", { campaignName, appName }), links),
  });
}

/** Ce que tous les emails d'après l'accord ont en commun. */
interface TesterEmailBase {
  testerName: string;
  campaignName: string;
  links: EmailLinks;
}

export interface MicroTestEmailInput extends TesterEmailBase {
  title: string;
  /** Rang du micro-test dans la campagne (`core.microTestStep`), `null` s'il est archivé. */
  step: JourneyStep | null;
  instructions: string | null;
  estimatedMinutes: number;
  questionCount: number;
  documentCount: number;
  /** Page où répondre. */
  answerUrl: string;
}

/** Un micro-test à faire : de quoi il s'agit, les consignes, et le lien pour y répondre. */
export function buildMicroTestEmail(input: MicroTestEmailInput): EmailContent {
  const title = cut(input.title.trim(), TITLE_MAX);
  const { campaignName, documentCount } = input;
  const instructions = input.instructions?.trim();
  return testerEmail(input, {
    subject: input.step
      ? t("bot.email.microTest.subjectStep", { campaignName, title, ...input.step })
      : t("bot.email.microTest.subject", { campaignName, title }),
    blocks: [
      { type: "text", text: t("bot.email.microTest.intro", { campaignName, title }) },
      {
        type: "text",
        text: t(
          input.questionCount === 1 ? "bot.microtest.durationOne" : "bot.microtest.durationMany",
          { minutes: input.estimatedMinutes, count: input.questionCount },
        ),
      },
      instructions ? { type: "quote", text: instructions } : null,
      documentCount > 0
        ? {
            type: "text",
            text: t(
              documentCount === 1
                ? "bot.email.microTest.documentsOne"
                : "bot.email.microTest.documentsMany",
              { count: documentCount },
            ),
          }
        : null,
      { type: "button", label: t("bot.email.answerButton"), url: input.answerUrl },
    ],
  });
}

export interface ReminderEmailInput extends TesterEmailBase {
  reminderNumber: ReminderNumber;
  title: string;
  step: JourneyStep | null;
  answerUrl: string;
  /** Relance 2 : heures avant le passage en inactif, annoncées au testeur. */
  hoursBeforeInactive: number;
}

/** Relance : le micro-test qui attend, et pour la seconde, quand les envois s'arrêteront. */
export function buildReminderEmail(input: ReminderEmailInput): EmailContent {
  const title = cut(input.title.trim(), TITLE_MAX);
  const { campaignName } = input;
  const label = input.step
    ? t("bot.reminder.labelStep", { title, ...input.step })
    : t("bot.reminder.label", { title });
  const first = input.reminderNumber === 1;
  return testerEmail(input, {
    subject: t(first ? "bot.email.reminder.subjectFirst" : "bot.email.reminder.subjectSecond", {
      campaignName,
      title,
    }),
    blocks: [
      {
        type: "text",
        text: first
          ? t("bot.email.reminder.first", { label, campaignName })
          : t("bot.email.reminder.second", {
              label,
              campaignName,
              delay: formatDelay(input.hoursBeforeInactive),
            }),
      },
      { type: "button", label: t("bot.email.answerButton"), url: input.answerUrl },
    ],
  });
}

export interface ReplyEmailInput extends TesterEmailBase {
  ownerName: string;
  question: string;
  reply: string;
}

/** Réponse du porteur : la question rappelée, puis la réponse entière. */
export function buildReplyEmail(input: ReplyEmailInput): EmailContent {
  const { campaignName, ownerName } = input;
  return testerEmail(input, {
    subject: t("bot.email.reply.subject", { campaignName, ownerName }),
    blocks: [
      { type: "text", text: t("bot.email.reply.intro", { campaignName, ownerName }) },
      { type: "quote", text: input.question },
      { type: "text", text: input.reply },
      { type: "text", text: t("bot.email.reply.again") },
    ],
  });
}

/** Salutation, contenu, puis les options du testeur et le pied de page. */
function testerEmail(
  { testerName, campaignName, links }: TesterEmailBase,
  { subject, blocks }: { subject: string; blocks: (EmailBlock | null)[] },
): EmailContent {
  return renderEmail({
    subject,
    blocks: [
      { type: "text", text: t("bot.email.helloName", { testerName }) },
      ...blocks,
      {
        type: "links",
        title: t("bot.email.options.title"),
        links: [
          { label: t("bot.email.options.where"), url: links.participation() },
          { label: t("bot.email.options.pause"), url: links.participation("pause") },
          { label: t("bot.email.options.resume"), url: links.participation("resume") },
          { label: t("bot.email.options.question"), url: links.participation("question") },
          { label: t("bot.email.options.stop"), url: links.participation("stop") },
        ],
      },
    ],
    footer: footer(t("bot.email.why", { campaignName, appName: t("app.name") }), links),
  });
}

function footer(why: string, links: EmailLinks): string[] {
  return [
    why,
    t("bot.email.noReply"),
    t("bot.welcome.privacy", { url: `${links.webUrl}${PRIVACY_PATH}` }),
  ];
}
