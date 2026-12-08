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
  // Modules Node chargés tels quels (pas empaquetés) : pg-boss, et la lecture des fichiers
  // importés (#76), qui embarque pdf.js et des dépendances optionnelles.
  serverExternalPackages: ["pg-boss", "mammoth", "unpdf"],
  experimental: {
    // Import d'un plan de test : fichier de 5 Mo au plus (IMPORT_LIMITS), plus les réglages.
    serverActions: { bodySizeLimit: "6mb" },
  },
  images: {
    // Avatars des porteurs (profil Discord).
    remotePatterns: [{ protocol: "https", hostname: "cdn.discordapp.com" }],
  },
};

export default nextConfig;
