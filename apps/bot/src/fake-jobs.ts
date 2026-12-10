import type { JobSender } from "@microbeta/jobs";

/** Une tâche placée, retenue par `fakeJobs`. */
export interface PlacedJob {
  name: string;
  data: object;
}

/**
 * Faux pg-boss pour les tests : retient les tâches placées, et refuse une clé déjà en attente
 * (politique `exclusive`), comme le vrai.
 */
export function fakeJobs(): { jobs: JobSender; sent: PlacedJob[] } {
  const keys = new Set<string>();
  const sent: PlacedJob[] = [];
  const jobs: JobSender = {
    async send(name, data, options) {
      const key = options.singletonKey ?? "";
      if (keys.has(key)) return null;
      keys.add(key);
      sent.push({ name, data });
      return `job-${sent.length}`;
    },
  };
  return { jobs, sent };
}
