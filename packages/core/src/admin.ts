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
