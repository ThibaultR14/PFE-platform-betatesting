export interface SpacingOptions {
  intervalMs: number;
  /** Pour les tests. */
  now?: () => number;
  /** Pour les tests. */
  sleep?: (ms: number) => Promise<void>;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * File d'attente espacée : un seul envoi à la fois, et au moins `intervalMs` entre le début de deux
 * envois. Les envois attendent leur tour dans l'ordre d'arrivée ; un échec ne bloque pas le suivant
 * (l'erreur revient seulement à son appelant).
 */
export function createSpacing({
  intervalMs,
  now = Date.now,
  sleep = realSleep,
}: SpacingOptions): (send: () => Promise<void>) => Promise<void> {
  let queue: Promise<void> = Promise.resolve();
  let lastStart = Number.NEGATIVE_INFINITY;

  return (send) => {
    const turn = queue.then(async () => {
      const wait = lastStart + intervalMs - now();
      if (wait > 0) await sleep(wait);
      lastStart = now();
      await send();
    });
    // Le suivant attend la fin de celui-ci, réussi ou non.
    queue = turn.catch(() => {});
    return turn;
  };
}
