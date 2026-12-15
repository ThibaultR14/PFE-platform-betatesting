import { createPrismaClient, type PrismaClient } from "@microbeta/db";
import {
  createBoss,
  registerWorkers,
  scheduleTick,
  startBoss,
  type JobSender,
} from "@microbeta/jobs";
import type { Client } from "discord.js";
import { loadConfig, type DiscordConfig } from "./config";
import { createAnnounceDeps } from "./discord/announce";
import { createComponents } from "./discord/buttons";
import { startDiscord } from "./discord/client";
import { createCommands } from "./discord/commands";
import { discordDmSender } from "./discord/dm";
import { throttleDms } from "./discord/throttle";
import { createTesterDeps } from "./discord/tester";
import { resendEmailSender } from "./email/resend";
import { throttleEmails } from "./email/throttle";
import { createJobHandlers } from "./jobs";
import { createShutdown, type ShutdownStep } from "./shutdown";

// Point d'entrée du bot : connecte Discord (si configuré), puis démarre pg-boss et les workers.
const config = loadConfig();
if (!config.webUrl) {
  console.warn(
    "[bot] PUBLIC_WEB_URL absente : les messages aux testeurs n'auront pas de lien vers le site (confidentialité…).",
  );
}
if (!config.testerLinkSecret) {
  console.warn(
    "[bot] TESTER_LINK_SECRET absente : les micro-tests n'auront pas de bouton « Répondre sur le web ».",
  );
}

if (!config.email) {
  console.warn(
    "[bot] RESEND_API_KEY et EMAIL_FROM absentes : les testeurs inscrits par email ne recevront rien, ni les testeurs injoignables leur email de secours.",
  );
} else if (!config.webUrl || !config.testerLinkSecret) {
  console.warn(
    "[bot] PUBLIC_WEB_URL ou TESTER_LINK_SECRET absente : les testeurs inscrits par email ne recevront rien (leurs emails ne sont faits que de liens vers le site).",
  );
}

const prisma = createPrismaClient(config.databaseUrl);
// Créée avant Discord (les réponses dans la conversation peuvent placer `fallback-email`), démarrée
// après.
const boss = createBoss(config.databaseUrl);
boss.on("error", (error) => console.error("[pg-boss]", error));

// Discord d'abord : un token refusé arrête le bot avant qu'il ne prenne des tâches.
const discord = config.discord ? await connectDiscord(config.discord, prisma, boss) : null;

await startBoss(boss);
const handlers = createJobHandlers({
  prisma,
  // Une seule file espacée pour tous les messages privés des tâches (accueil, micro-tests, relances,
  // réponses). Les messages qui suivent un clic du testeur partent sans attendre (`createComponents`).
  dm: discord ? throttleDms(discordDmSender(discord)) : null,
  jobs: boss,
  email: config.email ? throttleEmails(resendEmailSender(config.email)) : null,
  webUrl: config.webUrl,
  testerLinkSecret: config.testerLinkSecret,
});
await registerWorkers(boss, handlers, {
  onInvalidPayload: (error, jobId) =>
    console.error(`[jobs] tâche ${jobId} rejetée :`, error.message),
  onHandlerError: (name, error, jobId) =>
    console.error(`[jobs] ${name} ${jobId} a échoué :`, error),
});
await scheduleTick(boss);
console.log(
  `[bot] workers pg-boss démarrés${discord ? "" : " (sans Discord : variables DISCORD_* absentes)"}.`,
);

// Discord, puis pg-boss (les tâches en cours peuvent encore utiliser la BDD), puis la BDD.
const steps: ShutdownStep[] = [];
if (discord) steps.push({ name: "Discord", run: () => discord.destroy() });
steps.push({ name: "pg-boss", run: () => boss.stop({ graceful: true, timeout: 10_000 }) });
steps.push({ name: "Prisma", run: () => prisma.$disconnect() });

const shutdown = createShutdown(steps, { timeoutMs: 15_000, exit: (code) => process.exit(code) });
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));

async function connectDiscord(
  discordConfig: DiscordConfig,
  db: PrismaClient,
  jobs: JobSender,
): Promise<Client> {
  try {
    const tester = createTesterDeps(db, jobs, config.webUrl);
    const announce = createAnnounceDeps(db, jobs, config.webUrl);
    return await startDiscord(discordConfig, createCommands(tester, announce), (client) =>
      createComponents({
        prisma: db,
        dm: discordDmSender(client),
        jobs,
        tester,
        announce,
        webUrl: config.webUrl,
        testerLinkSecret: config.testerLinkSecret,
      }),
    );
  } catch (error) {
    console.error(
      "[bot] Connexion à Discord impossible. Vérifier DISCORD_BOT_TOKEN et DISCORD_APPLICATION_ID dans .env :",
      error,
    );
    process.exit(1);
  }
}
