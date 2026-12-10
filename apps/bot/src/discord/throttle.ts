import type { DmSender } from "../messaging";

/**
 * Intervalle minimal entre deux messages privés envoyés par les tâches. Ouvrir beaucoup de
 * conversations privées d'un coup peut faire passer le bot pour un spammeur : 100 testeurs qui
 * reçoivent leur micro-test au même tick (100 à 200 messages) sont servis en 2 à 4 minutes.
 */
export const DM_INTERVAL_MS = 1_000;

export interface ThrottleOptions {
  intervalMs?: number;
  /** Pour les tests. */
  now?: () => number;
  /** Pour les tests. */
  sleep?: (ms: number) => Promise<void>;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Enveloppe un `DmSender` : un seul message à la fois, et au moins `intervalMs` entre le début de
 * deux envois. Les envois attendent leur tour dans l'ordre d'arrivée ; un échec ne bloque pas le
 * suivant (l'erreur revient seulement à son appelant).
 *
 * Une seule instance pour toutes les tâches, sinon chacune aurait son propre rythme.
 */
export function throttleDms(
  sender: DmSender,
  { intervalMs = DM_INTERVAL_MS, now = Date.now, sleep = realSleep }: ThrottleOptions = {},
): DmSender {
  let queue: Promise<void> = Promise.resolve();
  let lastStart = Number.NEGATIVE_INFINITY;

  return {
    send(discordUserId, message) {
      const turn = queue.then(async () => {
        const wait = lastStart + intervalMs - now();
        if (wait > 0) await sleep(wait);
        lastStart = now();
        await sender.send(discordUserId, message);
      });
      // Le suivant attend la fin de celui-ci, réussi ou non.
      queue = turn.catch(() => {});
      return turn;
    },
  };
}
