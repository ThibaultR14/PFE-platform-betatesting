import { PLAN_LIMITS, type Plan } from "./billing";
import { DISPLAY_TIME_ZONE, timeZoneOffsetMinutes } from "./campaign-input";
import type { CampaignStatus } from "./campaign-status";

/*
 * Quotas des offres Gratuit et Pro (`PLAN_LIMITS`), appliqués côté serveur (#19) :
 * - campagnes actives : vérifié au lancement (seule transition qui fait monter le compte) ;
 * - testeurs par campagne : vérifié à l'inscription d'un testeur ;
 * - opérations IA par mois : vérifié avant « Générer le corpus » et « Découper avec l'IA ».
 * Passer de Pro à Gratuit ne coupe rien : seules les nouvelles actions au-delà sont refusées.
 */

export type QuotaKind = keyof (typeof PLAN_LIMITS)[Plan];

export const QUOTA_KINDS = [
  "activeCampaigns",
  "testersPerCampaign",
  "aiGenerationsPerMonth",
] as const satisfies readonly QuotaKind[];

export interface QuotaStatus {
  kind: QuotaKind;
  used: number;
  limit: number;
  /** Ce qui reste (jamais négatif, même après un passage de Pro à Gratuit). */
  remaining: number;
  /** Plus rien ne peut être ajouté. */
  reached: boolean;
}

export function quotaStatus(plan: Plan, kind: QuotaKind, used: number): QuotaStatus {
  const limit = PLAN_LIMITS[plan][kind];
  const remaining = Math.max(0, limit - used);
  return { kind, used, limit, remaining, reached: remaining === 0 };
}

/** `adding` de plus restent-ils dans la limite de l'offre ? */
export function canAdd(plan: Plan, kind: QuotaKind, used: number, adding = 1): boolean {
  return used + adding <= PLAN_LIMITS[plan][kind];
}

/**
 * Statuts qui occupent une place de campagne active. Une pause ne libère pas de place (sinon on
 * jonglerait entre pause et reprise) : seul « Terminer » en libère une.
 */
export const QUOTA_CAMPAIGN_STATUSES = [
  "ACTIVE",
  "PAUSED",
] as const satisfies readonly CampaignStatus[];

/** Un testeur désinscrit (`/stop`) ne compte plus dans la limite de sa campagne. */
export const UNCOUNTED_TESTER_STATUS = "OPTED_OUT";

/**
 * Nombre d'opérations IA d'après les lignes `AiUsage` : les appels d'une même opération (premier
 * appel + nouvelle tentative) partagent un `operationId`. Une ligne sans id (enregistrée avant
 * #19) compte pour une opération.
 */
export function countOperations(rows: readonly { operationId: string | null }[]): number {
  const operations = new Set<string>();
  let withoutId = 0;
  for (const { operationId } of rows) {
    if (operationId === null) withoutId++;
    else operations.add(operationId);
  }
  return operations.size + withoutId;
}

function parisMonth(now: Date, timeZone: string): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month") };
}

/** Le 1er du mois (`month` de 1 à 12, débordement accepté) à 00:00 dans `timeZone`, en UTC. */
function firstOfMonth(year: number, month: number, timeZone: string): Date {
  const localAsUtc = Date.UTC(year, month - 1, 1);
  // Aucun changement d'heure à Paris un 1er à minuit : le décalage de minuit est le bon.
  const offset = timeZoneOffsetMinutes(new Date(localAsUtc), timeZone);
  return new Date(localAsUtc - offset * 60_000);
}

/** Début du mois en cours, à l'heure de Paris : le quota IA mensuel repart de zéro à cet instant. */
export function monthStart(now: Date, timeZone = DISPLAY_TIME_ZONE): Date {
  const { year, month } = parisMonth(now, timeZone);
  return firstOfMonth(year, month, timeZone);
}

/** Début du mois suivant, à l'heure de Paris : quand le quota IA mensuel repart de zéro. */
export function nextMonthStart(now: Date, timeZone = DISPLAY_TIME_ZONE): Date {
  const { year, month } = parisMonth(now, timeZone);
  return firstOfMonth(year, month + 1, timeZone);
}
