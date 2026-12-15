import { defineConfig, devices } from "@playwright/test";
import {
  E2E_AUTH_SECRET,
  E2E_DISCORD_APPLICATION_ID,
  E2E_STRIPE_WEBHOOK_SECRET,
  E2E_TESTER_LINK_SECRET,
  e2eDatabaseUrl,
  E2E_ADMIN_DISCORD_IDS,
} from "./e2e/support/env";

// Tests de bout en bout du site (e2e/*.spec.ts). Lancer avec `pnpm test:e2e` depuis la racine.
// Postgres doit tourner : le serveur E2E utilise TEST_DATABASE_URL (migrée par `pnpm test:int`).
// En local : `next dev` sur le port 3100, pour ne pas réutiliser un `pnpm dev` lancé sur 3000
// (autre base, autre secret). Un serveur déjà lancé sur 3100 est réutilisé.
// En CI : `next build` puis `next start`, pour tester ce qui sera déployé.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "./e2e",
  testIgnore: "support/**",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["list"], ["html", { open: "never" }]] : "list",
  // Premières réponses lentes : serveur fraîchement construit (CI) ou route compilée à la
  // demande par next dev (local). 5 s par défaut ne suffisent pas toujours.
  // En local, `next dev` compile chaque route à sa première visite ; avec toute la suite en
  // parallèle, une compilation dépasse parfois 10 s (« Rendering… »). La CI teste un build : 10 s.
  expect: { timeout: isCI ? 10_000 : 20_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: isCI ? `pnpm build && pnpm start --port ${PORT}` : `pnpm dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 180_000,
    // Ces variables passent avant le .env de la racine (next.config ne les écrase pas) :
    // base de test, secret connu des tests (cookies de session signés par la fixture `owner`),
    // AUTH_URL sur le port E2E (Auth.js construit ses redirections à partir de cette URL).
    env: {
      DATABASE_URL: e2eDatabaseUrl(),
      AUTH_SECRET: E2E_AUTH_SECRET,
      AUTH_URL: `http://localhost:${PORT}`,
      AUTH_TRUST_HOST: "true",
      // Génération IA simulée : pas d'appel réseau ni de coût (packages/ai/src/fake.ts).
      AI_PROVIDER: "fake",
      // Discord simulé pour le lien d'invitation testeur (apps/web/src/server/discord-oauth.ts).
      DISCORD_API: "fake",
      // Application Discord connue : le lien « Ajouter Pipette à mon serveur » des réglages la porte.
      AUTH_DISCORD_ID: E2E_DISCORD_APPLICATION_ID,
      // Liens signés de la page web testeur (/t/<jeton>), signés aussi par les tests.
      TESTER_LINK_SECRET: E2E_TESTER_LINK_SECRET,
      // Choix « par email » affiché, quel que soit le .env local.
      TESTER_EMAIL_SIGNUP: "on",
      // Stripe simulé (apps/web/src/server/billing.ts) ; le webhook vérifie de vraies signatures.
      STRIPE_API: "fake",
      STRIPE_WEBHOOK_SECRET: E2E_STRIPE_WEBHOOK_SECRET,
      // Liste blanche de la page admin : la fixture donne cet id Discord au porteur admin.
      ADMIN_DISCORD_IDS: E2E_ADMIN_DISCORD_IDS.join(","),
    },
  },
});
