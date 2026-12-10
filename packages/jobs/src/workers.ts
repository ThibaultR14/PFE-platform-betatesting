import type { JobResult, PgBoss } from "pg-boss";
import {
  InvalidJobPayloadError,
  JOB_NAMES,
  parseJobPayload,
  type JobName,
  type JobPayload,
} from "./definitions";

export interface JobContext {
  jobId: string;
  /** Nombre de nouvelles tentatives déjà faites (0 au premier essai). */
  retryCount: number;
}

/**
 * Échec qu'un nouvel essai ne changerait pas (par ex. une requête que Discord refuse) : la tâche
 * part en échec définitif, sans consommer ses nouvelles tentatives.
 */
export class PermanentJobError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "PermanentJobError";
  }
}

/**
 * Un handler par tâche. Il doit pouvoir être rejoué sans doublon :
 * relire l'état en BDD avant d'agir, et ne rien faire si c'est déjà fait.
 * Lever une erreur fait relancer la tâche (selon `retryLimit`), sauf une `PermanentJobError`.
 */
export type JobHandlers = {
  [N in JobName]: (payload: JobPayload<N>, context: JobContext) => Promise<void>;
};

export interface RegisterOptions {
  /** Appelé quand une tâche reçue a un payload invalide (elle part en échec sans relance). */
  onInvalidPayload?: (error: InvalidJobPayloadError, jobId: string) => void;
  /**
   * Appelé quand un handler lève une erreur : la tâche sera relancée selon `retryLimit`, sauf pour
   * une `PermanentJobError`.
   */
  onHandlerError?: (name: JobName, error: unknown, jobId: string) => void;
}

/**
 * Branche un worker par tâche. Le payload est revalidé à la réception : une tâche écrite
 * à la main ou par une ancienne version du code part en échec définitif, sans appeler le handler.
 */
export async function registerWorkers(
  boss: PgBoss,
  handlers: JobHandlers,
  options: RegisterOptions = {},
): Promise<void> {
  for (const name of JOB_NAMES) {
    await registerWorker(boss, name, handlers[name], options);
  }
}

/**
 * Une tâche à la fois par file : les envois aux testeurs restent sous les limites de Discord (le
 * bot espace aussi ses messages privés). Ce sont les valeurs par défaut de pg-boss, écrites ici
 * parce que le débit en dépend.
 */
const WORK_OPTIONS = { perJobResults: true, localConcurrency: 1, batchSize: 1 } as const;

async function registerWorker<N extends JobName>(
  boss: PgBoss,
  name: N,
  handler: JobHandlers[N],
  options: RegisterOptions,
): Promise<void> {
  await boss.work<unknown>(name, WORK_OPTIONS, async (jobs) => {
    const results: JobResult[] = [];
    for (const job of jobs) {
      let payload: JobPayload<N>;
      try {
        payload = parseJobPayload(name, job.data);
      } catch (error) {
        if (!(error instanceof InvalidJobPayloadError)) throw error;
        options.onInvalidPayload?.(error, job.id);
        // `deadletter` : échec définitif, sans consommer les relances.
        results.push({ id: job.id, status: "deadletter", output: { error: error.message } });
        continue;
      }
      try {
        await handler(payload, { jobId: job.id, retryCount: job.retryCount });
        results.push({ id: job.id, status: "completed" });
      } catch (error) {
        options.onHandlerError?.(name, error, job.id);
        const message = error instanceof Error ? error.message : String(error);
        // `deadletter` : échec définitif ; `failed` : nouvel essai si `retryLimit` le permet.
        const status = error instanceof PermanentJobError ? "deadletter" : "failed";
        results.push({ id: job.id, status, output: { error: message } });
      }
    }
    return results;
  });
}

/** Planifie `scheduler-tick` toutes les minutes (idempotent : remplace la planification existante). */
export async function scheduleTick(boss: PgBoss): Promise<void> {
  await boss.schedule("scheduler-tick", "* * * * *", {}, { tz: "UTC" });
}
