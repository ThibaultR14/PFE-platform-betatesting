import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

// Le `.env` du projet est à la racine du monorepo (partagé avec le bot), alors que Next
// ne lit que celui de apps/web. Les variables déjà définies (Vercel, CI) ne sont pas écrasées.
const rootEnv = fileURLToPath(new URL("../../.env", import.meta.url));
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

const nextConfig: NextConfig = {
  transpilePackages: [
    "@microbeta/ai",
    "@microbeta/core",
    "@microbeta/db",
    "@microbeta/i18n",
    "@microbeta/jobs",
  ],
  // pg-boss reste un module Node chargé tel quel (pas empaqueté).
  serverExternalPackages: ["pg-boss"],
  images: {
    // Avatars des porteurs (profil Discord).
    remotePatterns: [{ protocol: "https", hostname: "cdn.discordapp.com" }],
  },
};

export default nextConfig;
