import type { DmSender } from "../messaging";
import { createSpacing, type SpacingOptions } from "../spacing";

/**
 * Intervalle minimal entre deux messages privés envoyés par les tâches. Ouvrir beaucoup de
 * conversations privées d'un coup peut faire passer le bot pour un spammeur : 100 testeurs qui
 * reçoivent leur micro-test au même tick (100 à 200 messages) sont servis en 2 à 4 minutes.
 */
export const DM_INTERVAL_MS = 1_000;

export type ThrottleOptions = Partial<SpacingOptions>;

/**
 * Enveloppe un `DmSender` : un seul message à la fois, et au moins `intervalMs` entre le début de
 * deux envois (`createSpacing`).
 *
 * Une seule instance pour toutes les tâches, sinon chacune aurait son propre rythme.
 */
export function throttleDms(
  sender: DmSender,
  { intervalMs = DM_INTERVAL_MS, ...clock }: ThrottleOptions = {},
): DmSender {
  const inTurn = createSpacing({ intervalMs, ...clock });
  return {
    send: (discordUserId, message) => inTurn(() => sender.send(discordUserId, message)),
  };
}
