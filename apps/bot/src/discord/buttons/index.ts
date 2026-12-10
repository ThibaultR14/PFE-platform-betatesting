import type { PrismaClient } from "@microbeta/db";
import type { JobSender } from "@microbeta/jobs";
import type { DmSender } from "../../messaging";
import { recordAnswer } from "../../microtest/answer";
import { testerWebLink, type WebLinkConfig } from "../../microtest/web-link";
import { deliverDm } from "../../outbound";
import { acceptConsent } from "../../welcome/consent";
import { announceComponents, type AnnounceDeps } from "../announce";
import {
  answerButton,
  pickSelect,
  skipButton,
  textModal,
  writeButton,
  type AnswerDeps,
} from "../answers/handlers";
import { testerComponents, type TesterDeps } from "../tester";
import { consentButton } from "./consent";
import type { BotButton, BotForm, BotModal, BotSelect } from "./types";

export type {
  BaseComponentInteraction,
  BotButton,
  BotForm,
  BotModal,
  BotSelect,
  ButtonInteraction,
  ComponentHandler,
  ComponentInteraction,
  FormInteraction,
  MessageUpdate,
  ModalInteraction,
  SelectInteraction,
} from "./types";

/**
 * Tous les composants du bot : boutons, menus de sélection et fenêtres de saisie. `modals` ne
 * servent que depuis un message (leur envoi le modifie) ; `forms` aussi depuis une commande.
 */
export interface BotComponents {
  buttons: readonly BotButton[];
  selects: readonly BotSelect[];
  modals: readonly BotModal[];
  forms: readonly BotForm[];
}

/**
 * Les composants ont besoin de la BDD, du lien web, d'un `DmSender` (pour envoyer la question
 * suivante en message privé), de la file pg-boss (`fallback-email` si ce message est refusé, #30),
 * des dépendances des boutons de base (`tester`) et de celles de l'annonce (`announce`, #29).
 */
export function createComponents({
  prisma,
  dm,
  jobs,
  tester,
  announce,
  ...webLink
}: {
  prisma: PrismaClient;
  dm: DmSender;
  jobs: JobSender;
  tester: TesterDeps;
  announce: AnnounceDeps;
} & WebLinkConfig): BotComponents {
  const base = testerComponents(tester);
  const announcement = announceComponents(announce);
  const answers: AnswerDeps = {
    record: (request) => recordAnswer(prisma, request),
    webLink: (testerId, assignmentId) => testerWebLink(webLink, testerId, assignmentId),
    send: (to, message) => deliverDm({ prisma, dm, jobs }, to, "MICROTEST", message),
  };
  return {
    buttons: [
      consentButton((testerId, discordUserId) => acceptConsent(prisma, testerId, discordUserId)),
      answerButton(answers),
      skipButton(answers),
      writeButton(),
      ...base.buttons,
      ...announcement.buttons,
    ],
    selects: [pickSelect(answers), ...base.selects, ...announcement.selects],
    modals: [textModal(answers)],
    forms: base.forms,
  };
}

/** Indexe des handlers par préfixe. Deux handlers du même préfixe sont une erreur de code. */
export function componentMap<H extends { prefix: string }>(
  list: readonly H[],
): ReadonlyMap<string, H> {
  const map = new Map<string, H>();
  for (const handler of list) {
    if (map.has(handler.prefix)) {
      throw new Error(`Composant déclaré deux fois : ${handler.prefix}`);
    }
    map.set(handler.prefix, handler);
  }
  return map;
}
