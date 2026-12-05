import "server-only";
import { createSenderBoss, startBoss, type JobSender, type PgBoss } from "@microbeta/jobs";

/*
 * Envoi de tâches pg-boss depuis le site (ex. `send-welcome` après l'inscription d'un testeur).
 * Une seule instance par processus, démarrée à la première utilisation ; elle ne fait qu'envoyer
 * (le bot traite les tâches).
 */

const globalForJobs = globalThis as unknown as { microbetaJobs?: Promise<PgBoss> };

export function jobSender(): Promise<JobSender> {
  globalForJobs.microbetaJobs ??= startBoss(createSenderBoss(process.env.DATABASE_URL ?? "")).catch(
    (error: unknown) => {
      // Un échec (base indisponible) ne doit pas bloquer les essais suivants.
      globalForJobs.microbetaJobs = undefined;
      throw error;
    },
  );
  return globalForJobs.microbetaJobs;
}
