// Point d'entrée de `prisma db seed` (configuré dans prisma.config.ts) : les données de la démo
// jury (docs/demo.md).
import path from "node:path";
import { parseDiscordUserId, signTesterLink, testerLinkUrl } from "@microbeta/core";
import { config } from "dotenv";
import { createPrismaClient } from "../src/client";
import { seed } from "../src/seed";

config({ path: path.resolve(import.meta.dirname, "../../../.env"), quiet: true });

const rawOwner = process.env.DEMO_OWNER_DISCORD_ID?.trim();
const ownerDiscordId = rawOwner ? parseDiscordUserId(rawOwner) : null;
if (rawOwner && !ownerDiscordId) {
  throw new Error("DEMO_OWNER_DISCORD_ID doit être un identifiant Discord (17 à 20 chiffres).");
}

const webUrl = (process.env.PUBLIC_WEB_URL || process.env.AUTH_URL || "http://localhost:3000")
  .trim()
  .replace(/\/+$/, "");

const prisma = createPrismaClient(process.env.DATABASE_URL ?? "");
try {
  const result = await seed(prisma, new Date(), { ownerDiscordId });
  console.log("Données de démo insérées.");
  console.log(
    ownerDiscordId
      ? `Porteur : votre compte Discord (${ownerDiscordId}).`
      : "Porteur : « Léa (porteuse démo) », par la connexion de dev (DEMO_OWNER_DISCORD_ID pour utiliser votre compte).",
  );
  console.log(`Invitation des testeurs : ${webUrl}/join/${result.inviteCode}`);

  // Plan B de la démo : la page web testeur, sans Discord.
  const secret = process.env.TESTER_LINK_SECRET;
  if (secret) {
    const { testerId, assignmentId, testerName } = result.openAssignment;
    const token = await signTesterLink({ testerId, assignmentId }, secret);
    console.log(`Page testeur de ${testerName} (7 jours) : ${testerLinkUrl(webUrl, token)}`);
  } else {
    console.log("TESTER_LINK_SECRET vide : pas de lien de page testeur.");
  }
} finally {
  await prisma.$disconnect();
}
