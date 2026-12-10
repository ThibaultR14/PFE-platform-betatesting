/*
 * Bot sur le serveur du porteur (#29) : le porteur ajoute Pipette à son serveur Discord, puis
 * `/annonce-campagne` publie l'annonce dans un salon et enregistre le serveur et le salon.
 */

const DISCORD = "https://discord.com";

/**
 * Lien d'ajout du bot à un serveur. Scopes `bot` (le bot devient membre, donc peut écrire en privé
 * aux membres qui cliquent sur « Participer ») et `applications.commands` (`/annonce-campagne`).
 * Aucune permission : l'annonce est la réponse à la commande, qui passe sans droit dans le salon.
 */
export function discordBotInviteUrl(applicationId: string): string {
  const params = new URLSearchParams({
    client_id: applicationId,
    scope: "bot applications.commands",
    permissions: "0",
  });
  return `${DISCORD}/oauth2/authorize?${params.toString()}`;
}

/** Lien vers un salon d'un serveur (ouvre l'application Discord, ou le site). */
export function discordChannelUrl(guildId: string, channelId: string): string {
  return `${DISCORD}/channels/${encodeURIComponent(guildId)}/${encodeURIComponent(channelId)}`;
}
