import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Le .env de la racine (TEST_DATABASE_URL en local). En CI, les variables viennent du workflow.
const rootEnv = fileURLToPath(new URL("../../../../.env", import.meta.url));
if (existsSync(rootEnv)) {
  process.loadEnvFile(rootEnv);
}

/** Secret de session du serveur E2E : les tests signent leurs cookies avec lui. */
export const E2E_AUTH_SECRET = "e2e-secret-ne-pas-utiliser-en-production-0000";

/** Secret des liens signés testeurs du serveur E2E : les tests signent leurs liens avec lui. */
export const E2E_TESTER_LINK_SECRET = "e2e-secret-liens-testeurs-ne-pas-utiliser-0000";

/** Application Discord du serveur E2E (`AUTH_DISCORD_ID`) : le lien d'ajout du bot la porte. */
export const E2E_DISCORD_APPLICATION_ID = "100000000000000042";

/** Secret des webhooks Stripe du serveur E2E : les tests signent leurs événements avec lui. */
export const E2E_STRIPE_WEBHOOK_SECRET = "whsec_e2e_ne_pas_utiliser_en_production";

/**
 * Ids Discord admin du serveur E2E (`ADMIN_DISCORD_IDS`). `discordId` est unique : deux tests admin
 * qui tournent en parallèle ont chacun le leur.
 */
export const E2E_ADMIN_DISCORD_ID = "e2e-admin";
export const E2E_ADMIN_ERASE_DISCORD_ID = "e2e-admin-erase";
export const E2E_ADMIN_DISCORD_IDS = [E2E_ADMIN_DISCORD_ID, E2E_ADMIN_ERASE_DISCORD_ID];

/** Cookie de session d'Auth.js en HTTP (en HTTPS, il est préfixé par `__Secure-`). */
export const SESSION_COOKIE = "authjs.session-token";

/**
 * Base du serveur E2E : TEST_DATABASE_URL, jamais la base de dev.
 * Même garde-fou que les tests d'intégration : « test » dans le nom de la base.
 */
export function e2eDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL ?? "";
  let name = "";
  try {
    name = decodeURIComponent(new URL(url).pathname.slice(1));
  } catch {
    // URL invalide : refusée ci-dessous.
  }
  if (!name.includes("test")) {
    throw new Error(
      `Les tests E2E ont besoin de TEST_DATABASE_URL, sur une base dont le nom contient "test". Base reçue : "${name}"`,
    );
  }
  return url;
}
