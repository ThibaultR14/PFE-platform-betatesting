import type { AnnounceDeps } from "../announce/handlers";
import type { TesterDeps } from "../tester/handlers";
import { aide } from "./aide";
import { annonce } from "./annonce";
import { suivant } from "./next";
import { question } from "./question";
import { testerCommand } from "./tester";
import type { BotCommand } from "./types";

export type {
  BotCommand,
  CommandInteraction,
  EphemeralReply,
  GuildContext,
  InteractionReply,
  InteractionUser,
  PublicReply,
} from "./types";

/**
 * Toutes les slash commands du bot. Une commande retirée d'ici disparaît de Discord au démarrage
 * suivant.
 */
export function createCommands(deps: TesterDeps, announce: AnnounceDeps): readonly BotCommand[] {
  return [
    aide(deps),
    question(deps),
    suivant(deps),
    testerCommand("pause", "pause", deps),
    testerCommand("reprendre", "resume", deps),
    testerCommand("stop", "stop", deps),
    annonce(announce),
  ];
}

/** Indexe les commandes par nom. Deux commandes du même nom sont une erreur de code. */
export function commandMap(list: readonly BotCommand[]): ReadonlyMap<string, BotCommand> {
  const map = new Map<string, BotCommand>();
  for (const command of list) {
    if (map.has(command.data.name)) {
      throw new Error(`Commande déclarée deux fois : /${command.data.name}`);
    }
    map.set(command.data.name, command);
  }
  return map;
}
