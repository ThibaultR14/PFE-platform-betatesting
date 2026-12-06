import { z } from "zod";

/**
 * Saisie d'une campagne par le porteur (formulaire de création, plus tard de modification).
 * Comme `parseAnswer`, on renvoie des codes d'erreur par champ : le site les traduit (packages/i18n).
 */

export const CAMPAIGN_LIMITS = {
  nameMax: 100,
  descriptionMin: 20,
  descriptionMax: 5_000,
  urlMax: 2_000,
  // Le message d'accueil entre dans un message Discord, limité à 2 000 caractères.
  welcomeMessageMax: 1_000,
} as const;

/** Fuseau d'affichage du MVP (docs/architecture.md). */
export const DISPLAY_TIME_ZONE = "Europe/Paris";

export const CAMPAIGN_FIELDS = [
  "name",
  "productDescription",
  "productUrl",
  "deadline",
  "welcomeMessage",
] as const;

export type CampaignField = (typeof CAMPAIGN_FIELDS)[number];

export type CampaignInputError =
  "required" | "tooShort" | "tooLong" | "invalidUrl" | "invalidDate" | "pastDate";

const ERRORS: readonly CampaignInputError[] = [
  "required",
  "tooShort",
  "tooLong",
  "invalidUrl",
  "invalidDate",
  "pastDate",
];

export interface CampaignInput {
  name: string;
  productDescription: string;
  productUrl: string | null;
  /** Fin du jour choisi à Paris (23:59:59), en UTC. */
  deadline: Date | null;
  welcomeMessage: string | null;
}

export type CampaignFieldErrors = Partial<Record<CampaignField, CampaignInputError>>;

export type ParsedCampaignInput =
  { ok: true; value: CampaignInput } | { ok: false; errors: CampaignFieldErrors };

/** Valeurs brutes du formulaire (`FormData.get`) : texte, fichier ou absent. */
export type RawCampaignInput = Partial<Record<CampaignField, unknown>>;

/** Décalage (minutes) entre l'heure locale de `timeZone` et UTC, à l'instant donné. */
export function timeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60_000);
}

/**
 * `AAAA-MM-JJ` (champ `<input type="date">`) → fin de ce jour à Paris (23:59:59), en UTC.
 * `null` si la date n'existe pas (ex. 2026-02-30).
 */
export function deadlineFromDateInput(value: string, timeZone = DISPLAY_TIME_ZONE): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const localAsUtc = Date.UTC(year, month - 1, day, 23, 59, 59);
  const check = new Date(localAsUtc);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  // Aucun changement d'heure à Paris vers minuit : le décalage de 23:59 est celui du jour.
  const offset = timeZoneOffsetMinutes(new Date(localAsUtc), timeZone);
  return new Date(localAsUtc - offset * 60_000);
}

/** Inverse de `deadlineFromDateInput` : la date à Paris, au format `AAAA-MM-JJ`. */
export function dateInputFromDeadline(deadline: Date, timeZone = DISPLAY_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(deadline);
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".");
  } catch {
    return false;
  }
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function schema(now: Date) {
  return z.object({
    name: z
      .string()
      .min(1, { error: "required" })
      .max(CAMPAIGN_LIMITS.nameMax, { error: "tooLong" }),
    productDescription: z
      .string()
      .min(1, { error: "required" })
      .min(CAMPAIGN_LIMITS.descriptionMin, { error: "tooShort" })
      .max(CAMPAIGN_LIMITS.descriptionMax, { error: "tooLong" }),
    productUrl: z
      .string()
      .max(CAMPAIGN_LIMITS.urlMax, { error: "tooLong" })
      .refine((v) => v === "" || isHttpUrl(v), { error: "invalidUrl" })
      .transform((v) => v || null),
    deadline: z.string().transform((v, ctx): Date | null => {
      if (v === "") return null;
      const deadline = deadlineFromDateInput(v);
      if (!deadline) {
        ctx.addIssue({ code: "custom", message: "invalidDate" });
        return z.NEVER;
      }
      if (deadline.getTime() <= now.getTime()) {
        ctx.addIssue({ code: "custom", message: "pastDate" });
        return z.NEVER;
      }
      return deadline;
    }),
    welcomeMessage: z
      .string()
      .max(CAMPAIGN_LIMITS.welcomeMessageMax, { error: "tooLong" })
      .transform((v) => v || null),
  });
}

/**
 * Vérifie et normalise la saisie : espaces retirés, champs facultatifs vides → `null`,
 * date limite convertie. Une seule erreur par champ (la première).
 */
export function parseCampaignInput(raw: RawCampaignInput, now: Date): ParsedCampaignInput {
  const input = Object.fromEntries(CAMPAIGN_FIELDS.map((field) => [field, text(raw[field])]));
  const result = schema(now).safeParse(input);
  if (result.success) return { ok: true, value: result.data };

  const errors: CampaignFieldErrors = {};
  for (const issue of result.error.issues) {
    const field = CAMPAIGN_FIELDS.find((f) => f === issue.path[0]);
    const code = ERRORS.find((e) => e === issue.message);
    if (field && code && !errors[field]) errors[field] = code;
  }
  return { ok: false, errors };
}
