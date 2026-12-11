import { hoursBetween, questionOptions, type AnswerValue, type JourneyStep } from "@microbeta/core";
import type { QuestionType } from "@microbeta/db";
import { t } from "@microbeta/i18n";
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  type APIActionRowComponent,
  type APIComponentInMessageActionRow,
} from "discord.js";
import {
  answerButtonId,
  choiceToken,
  NO_TOKEN,
  pickMenuId,
  ratingToken,
  skipButtonId,
  writeButtonId,
  YES_TOKEN,
  type QuestionRef,
} from "../discord/answers/custom-id";
import type { DmFile, DmMessage } from "../messaging";
import type { DocumentButton } from "./documents";

/** Limite Discord d'un message. */
export const DISCORD_MESSAGE_MAX = 2_000;
/** Les consignes sont coupées au-delà : le reste du message doit tenir à côté. */
export const INSTRUCTIONS_MAX = 600;
/** L'énoncé d'une question est coupé au-delà (le texte complet reste sur la page web). */
export const PROMPT_MAX = 500;
/** Un choix est coupé au-delà : c'est aussi la limite d'un libellé de bouton ou de menu Discord. */
export const OPTION_MAX = 80;
/** Jusqu'à ce nombre de choix, une question SINGLE a un bouton par choix (une rangée), au-delà un menu. */
export const SINGLE_BUTTONS_MAX = 5;
/** Une réponse rappelée sous la question est coupée au-delà. */
export const ANSWER_SHOWN_MAX = 300;
const TITLE_MAX = 150;

type ActionRow = APIActionRowComponent<APIComponentInMessageActionRow>;

/** Ce que le message a besoin de savoir d'une question. */
export interface QuestionView {
  id: string;
  type: QuestionType;
  prompt: string;
  /** Champ JSON `Question.options` : une liste de textes pour SINGLE et MULTI. */
  options: unknown;
  required: boolean;
  version: number;
}

export interface QuestionMessageData {
  assignmentId: string;
  question: QuestionView;
  /** Numéro de la question (à partir de 1) et nombre de questions actives du micro-test. */
  number: number;
  count: number;
  /** URL signée de la page web testeur, `null` si le lien n'est pas configuré. */
  webLink: string | null;
  /**
   * Ajoute la phrase qui présente le bouton « Répondre sur le web » : pour la première question
   * quand elle part à part, après le message des documents (#84).
   */
  webHint?: boolean;
}

export interface MicroTestMessageData {
  assignmentId: string;
  title: string;
  campaignName: string;
  /** Rang du micro-test dans la campagne (`core.microTestStep`), `null` s'il est archivé. */
  step: JourneyStep | null;
  instructions: string | null;
  estimatedMinutes: number;
  /** Nombre de questions actives du micro-test. */
  questionCount: number;
  /** La première question, posée dans ce message. */
  question: QuestionView;
  /** URL signée de la page web testeur, `null` si le lien n'est pas configuré. */
  webLink: string | null;
}

/** Documents du micro-test prêts à partir (#84) : voir `planDocuments`. */
export interface MicroTestDocuments {
  /** Fichiers joints au message (contenu déjà lu). */
  files: DmFile[];
  buttons: DocumentButton[];
  /** Libellés des documents à voir sur la page web. */
  unavailable: string[];
}

export type MicroTestIntroData = Omit<
  MicroTestMessageData,
  "assignmentId" | "question" | "webLink"
> & {
  documents: MicroTestDocuments;
};

/** Boutons lien par rangée, limite Discord. */
const BUTTONS_PER_ROW = 5;
/** La liste des documents à voir sur le web est coupée au-delà. */
const UNAVAILABLE_MAX = 300;

/**
 * Message privé qui ouvre un micro-test : titre, durée, consignes, première question avec ses
 * boutons de réponse, et le bouton « Répondre sur le web » si le lien est disponible.
 */
export function buildMicroTestMessage(data: MicroTestMessageData): DmMessage {
  const paragraphs = [
    ...introParagraphs(data),
    t("bot.microtest.buttonsOnly"),
    questionContent(data.question, 1, data.questionCount),
    data.webLink ? t("bot.microtest.webHint") : null,
  ];

  return {
    content: joinParagraphs(paragraphs),
    components: questionComponents(data.assignmentId, data.question, data.webLink),
  };
}

/**
 * Message privé qui ouvre un micro-test avec des documents (#84) : titre, durée, consignes, puis
 * les documents (fichiers joints, liens en boutons). La première question part dans un second
 * message (`buildQuestionMessage`, avec `webHint`), qui perdra ses boutons à la réponse : ceux
 * des documents, ici, restent pour toute la durée du micro-test. La phrase sur le web va avec la
 * question : c'est sous elle qu'est le bouton « Répondre sur le web ».
 */
export function buildMicroTestIntroMessage(data: MicroTestIntroData): DmMessage {
  const { files, buttons } = data.documents;
  const paragraphs = [
    ...introParagraphs(data),
    documentsContent(data.documents),
    t("bot.microtest.buttonsOnly"),
  ];

  const rows: ActionRow[] = [];
  for (let i = 0; i < buttons.length; i += BUTTONS_PER_ROW) {
    rows.push(
      buttonRow(
        buttons
          .slice(i, i + BUTTONS_PER_ROW)
          .map(({ label, url }) =>
            new ButtonBuilder()
              .setStyle(ButtonStyle.Link)
              .setURL(url)
              .setLabel(cut(label.trim(), OPTION_MAX)),
          ),
      ),
    );
  }

  return {
    content: joinParagraphs(paragraphs),
    components: rows,
    ...(files.length > 0 ? { files } : {}),
  };
}

/** Section « Documents » : ce qui est joint, ce qui est en bouton, ce qui est sur le web. */
export function documentsContent({ files, buttons, unavailable }: MicroTestDocuments): string {
  const lines = [t("bot.microtest.documents.title")];
  if (files.length > 0) {
    lines.push(
      t(
        files.length === 1
          ? "bot.microtest.documents.filesOne"
          : "bot.microtest.documents.filesMany",
      ),
    );
  }
  if (buttons.length > 0) {
    lines.push(
      t(
        buttons.length === 1
          ? "bot.microtest.documents.linksOne"
          : "bot.microtest.documents.linksMany",
      ),
    );
  }
  if (unavailable.length > 0) {
    const labels = cut(unavailable.map((label) => label.trim()).join(", "), UNAVAILABLE_MAX);
    lines.push(t("bot.microtest.documents.unavailable", { labels }));
  }
  lines.push(t("bot.microtest.documents.keep"));
  return lines.join("\n");
}

/** Titre, campagne et rang, durée, puis les consignes en citation. */
function introParagraphs(
  data: Pick<
    MicroTestMessageData,
    "title" | "campaignName" | "step" | "instructions" | "estimatedMinutes" | "questionCount"
  >,
): (string | null)[] {
  const campaignName = cut(data.campaignName.trim(), TITLE_MAX);
  const header = [
    t("bot.microtest.title", { title: cut(data.title.trim(), TITLE_MAX) }),
    data.step
      ? t("bot.microtest.campaignStep", { campaignName, ...data.step })
      : t("bot.microtest.campaignOnly", { campaignName }),
    data.questionCount === 1
      ? t("bot.microtest.durationOne", { minutes: data.estimatedMinutes })
      : t("bot.microtest.durationMany", {
          minutes: data.estimatedMinutes,
          count: data.questionCount,
        }),
  ].join("\n");
  return [header, quote(data.instructions)];
}

/** Paragraphes non vides, séparés par une ligne blanche, coupés à la limite d'un message. */
function joinParagraphs(paragraphs: (string | null)[]): string {
  const kept = paragraphs.filter((p): p is string => p !== null && p !== "");
  return cut(kept.join("\n\n"), DISCORD_MESSAGE_MAX);
}

/**
 * Message d'une question suivante (la 2e, la 3e…, ou la 1re après le message des documents), avec
 * ses boutons de réponse.
 */
export function buildQuestionMessage(data: QuestionMessageData): DmMessage {
  return {
    content: joinParagraphs([
      questionContent(data.question, data.number, data.count),
      data.webHint && data.webLink ? t("bot.microtest.webHint") : null,
    ]),
    components: questionComponents(data.assignmentId, data.question, data.webLink),
  };
}

/**
 * Texte d'une question : « Question n/N », l'énoncé, et une ligne qui dit comment répondre selon
 * le type (avec la liste des choix pour SINGLE et MULTI).
 */
export function questionContent(question: QuestionView, number: number, count: number): string {
  const header = t("bot.microtest.questionHeader", { number, count });
  const prompt = cut(question.prompt.trim(), PROMPT_MAX);
  const optional = question.required ? "" : ` ${t("bot.microtest.optional")}`;
  const lines = [header, `${prompt}${optional}`, `_${t(`bot.microtest.hint.${question.type}`)}_`];

  if (question.type === "SINGLE" || question.type === "MULTI") {
    displayOptions(question.options).forEach((option, i) => lines.push(`${i + 1}. ${option}`));
  }
  return lines.join("\n");
}

/**
 * Rangées de composants sous une question :
 * - de quoi répondre : 5 boutons (RATING), Oui/Non (YESNO), un bouton par choix ou un menu (SINGLE),
 *   un menu (MULTI), un bouton qui ouvre la fenêtre de saisie (TEXT) ;
 * - puis « Passer » si la question est facultative, et « Répondre sur le web » si le lien existe.
 */
export function questionComponents(
  assignmentId: string,
  question: QuestionView,
  webLink: string | null,
): ActionRow[] {
  const ref: QuestionRef = { assignmentId, questionId: question.id, version: question.version };
  const rows: ActionRow[] = [];
  const answer = answerRow(ref, question);
  if (answer) rows.push(answer);

  const extra: ButtonBuilder[] = [];
  if (!question.required) {
    extra.push(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Secondary)
        .setCustomId(skipButtonId(ref))
        .setLabel(t("bot.answer.skip")),
    );
  }
  if (webLink) {
    extra.push(
      new ButtonBuilder()
        .setStyle(ButtonStyle.Link)
        .setURL(webLink)
        .setLabel(t("bot.microtest.webButton")),
    );
  }
  if (extra.length > 0) rows.push(buttonRow(extra));
  return rows;
}

/**
 * Contenu du message d'une question après la réponse : le texte d'origine, puis la réponse.
 * Le texte d'origine est coupé si besoin, pour que la réponse reste visible.
 */
export function answeredContent(original: string, value: AnswerValue): string {
  return withNote(original, answerText(value));
}

/** Contenu du message d'une question modifiée depuis l'envoi : le texte d'origine, puis l'avertissement. */
export function staleContent(original: string): string {
  return withNote(original, t("bot.answer.stale"));
}

/** Rappel de la réponse enregistrée. `null` : question passée. */
export function answerText(value: AnswerValue): string {
  if (value === null) return t("bot.answer.skipped");
  let shown: string;
  if (typeof value === "boolean") shown = t(value ? "bot.answer.yes" : "bot.answer.no");
  else if (typeof value === "number") shown = t("bot.answer.rating", { rating: value });
  else if (Array.isArray(value)) shown = value.join(", ");
  else shown = value;
  return t("bot.answer.recorded", { value: cut(shown.replace(/\s+/g, " "), ANSWER_SHOWN_MAX) });
}

/** Progression du testeur dans la campagne, à la fin d'un micro-test (`core.testerJourney`). */
export interface CompletionProgress {
  campaignName: string;
  completed: number;
  total: number;
}

/**
 * Message de fin de micro-test : merci, la progression dans la campagne, puis quand arrive le
 * suivant, et qu'on peut le demander tout de suite (bouton ⏭️ ou `/suivant`, #105).
 * `nextAt` vaut `null` s'il n'y en a pas (dernier micro-test, ou suivant après la date limite).
 * Testeur en pause (`paused`) : le suivant attend qu'il reprenne.
 */
export function completionContent(
  progress: CompletionProgress,
  nextAt: Date | null,
  now: Date,
  paused = false,
): string {
  const { completed, total } = progress;
  const campaignName = cut(progress.campaignName.trim(), TITLE_MAX);
  const lines = [
    t("bot.answer.completed"),
    t(completed < 2 ? "bot.answer.progressOne" : "bot.answer.progressMany", {
      campaignName,
      completed,
      total,
    }),
  ];
  if (!nextAt) lines.push(t("bot.answer.last"));
  else if (paused) lines.push(t("bot.answer.paused"));
  else if (!offersNextNow(nextAt, now, paused)) lines.push(t("bot.answer.nextSoon"));
  else {
    lines.push(
      t("bot.answer.nextIn", { delay: formatDelay(hoursBetween(now, nextAt)) }),
      t("bot.answer.skipWait"),
    );
  }
  return lines.join("\n");
}

/**
 * Vrai si le message de fin propose de recevoir le suivant tout de suite (bouton ⏭️, #105) : il y
 * en a un, le testeur n'est pas en pause, et il arrive dans une heure ou plus.
 */
export function offersNextNow(nextAt: Date | null, now: Date, paused: boolean): boolean {
  return nextAt !== null && !paused && hoursBetween(now, nextAt) >= 1;
}

/** Délai arrondi, en heures sous un jour, en jours au-delà. */
export function formatDelay(hours: number): string {
  const h = Math.max(1, Math.round(hours));
  if (h < 24)
    return h === 1 ? t("bot.answer.delay.hour") : t("bot.answer.delay.hours", { count: h });
  const days = Math.round(h / 24);
  return days === 1 ? t("bot.answer.delay.day") : t("bot.answer.delay.days", { count: days });
}

/** Choix d'une question SINGLE ou MULTI, tels qu'affichés : numérotés comme dans `core`, coupés. */
export function displayOptions(options: unknown): string[] {
  return questionOptions(options).map((option) => cut(option, OPTION_MAX));
}

function answerRow(ref: QuestionRef, question: QuestionView): ActionRow | null {
  switch (question.type) {
    case "RATING":
      return buttonRow(
        [1, 2, 3, 4, 5].map((rating) =>
          answerButton(answerButtonId(ref, ratingToken(rating)), String(rating)),
        ),
      );
    case "YESNO":
      return buttonRow([
        answerButton(answerButtonId(ref, YES_TOKEN), t("bot.answer.yes")),
        answerButton(answerButtonId(ref, NO_TOKEN), t("bot.answer.no")),
      ]);
    case "TEXT":
      return buttonRow([answerButton(writeButtonId(ref), t("bot.answer.write"))]);
    case "SINGLE": {
      const options = displayOptions(question.options);
      if (options.length === 0) return null;
      if (options.length <= SINGLE_BUTTONS_MAX) {
        return buttonRow(
          options.map((option, i) => answerButton(answerButtonId(ref, choiceToken(i)), option)),
        );
      }
      return selectRow(ref, options, 1);
    }
    case "MULTI": {
      const options = displayOptions(question.options);
      return options.length === 0 ? null : selectRow(ref, options, options.length);
    }
  }
}

function answerButton(customId: string, label: string): ButtonBuilder {
  return new ButtonBuilder().setStyle(ButtonStyle.Primary).setCustomId(customId).setLabel(label);
}

function buttonRow(buttons: ButtonBuilder[]): ActionRow {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(buttons).toJSON();
}

/** Menu de sélection : la valeur de chaque choix est son numéro, traduit en texte par `core`. */
function selectRow(ref: QuestionRef, options: string[], maxValues: number): ActionRow {
  const menu = new StringSelectMenuBuilder()
    .setCustomId(pickMenuId(ref))
    .setPlaceholder(t(maxValues === 1 ? "bot.answer.pickOne" : "bot.answer.pickMany"))
    .setMinValues(1)
    .setMaxValues(maxValues)
    .addOptions(options.map((label, i) => ({ label, value: String(i) })));
  return new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(menu).toJSON();
}

function withNote(original: string, note: string): string {
  return `${cut(original, DISCORD_MESSAGE_MAX - note.length - 2)}\n\n${note}`;
}

/** Texte en citation Discord (`> ` devant chaque ligne), coupé s'il est trop long. */
export function quote(text: string | null, max: number = INSTRUCTIONS_MAX): string | null {
  const trimmed = text?.trim();
  if (!trimmed) return null;
  return cut(trimmed, max)
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

/** Coupe un texte à `max` caractères, points de suspension compris. */
export function cut(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}
