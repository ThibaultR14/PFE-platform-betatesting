import { parseTesterEmail } from "./tester-email";

/*
 * Accès à la page admin : liste blanche d'ids Discord (`ADMIN_DISCORD_IDS`), séparés par des
 * virgules ou des espaces. Vide ou absente : personne n'est admin.
 */

export function parseAdminDiscordIds(raw: string | undefined): ReadonlySet<string> {
  return new Set(
    (raw ?? "")
      .split(/[\s,;]+/)
      .map((id) => id.trim())
      .filter((id) => id.length > 0),
  );
}

export function isAdminDiscordId(
  discordId: string | null | undefined,
  admins: ReadonlySet<string>,
): boolean {
  return typeof discordId === "string" && discordId.length > 0 && admins.has(discordId);
}

/**
 * Id Discord d'un utilisateur (« snowflake » : 17 à 20 chiffres), saisi à la main par l'admin pour
 * une demande de suppression RGPD. Espaces autour ignorés ; sinon `null`.
 */
export function parseDiscordUserId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const id = raw.trim();
  return /^\d{17,20}$/.test(id) ? id : null;
}

/** Ce qui retrouve un testeur dans toutes les campagnes : son compte Discord ou son email (#107). */
export type TesterIdentifier =
  { kind: "discord"; discordUserId: string } | { kind: "email"; email: string };

/** Saisie de l'admin : un id Discord ou une adresse email ; sinon `null`. */
export function parseTesterIdentifier(raw: unknown): TesterIdentifier | null {
  const discordUserId = parseDiscordUserId(raw);
  if (discordUserId) return { kind: "discord", discordUserId };
  const email = parseTesterEmail(raw);
  return email.ok && email.value ? { kind: "email", email: email.value } : null;
}
