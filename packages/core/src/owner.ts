/** Les champs du profil Discord (OAuth, scope `identify email`) qui nous servent. */
export interface DiscordOwnerProfile {
  id: string;
  username: string;
  discriminator?: string | null;
  global_name?: string | null;
  avatar?: string | null;
  email?: string | null;
  verified?: boolean | null;
}

/** Les champs de `User` tirés du profil Discord, réécrits à chaque connexion. */
export interface OwnerFields {
  discordId: string;
  name: string;
  email: string | null;
  avatarUrl: string;
}

const DISCORD_CDN = "https://cdn.discordapp.com";

/**
 * URL de l'avatar Discord. Sans avatar personnalisé, l'un des avatars par défaut :
 * calculé à partir de l'id pour les nouveaux pseudos (discriminator "0"),
 * à partir du discriminator pour les anciens (« pseudo#1234 »).
 * Voir https://discord.com/developers/docs/reference#image-formatting
 */
export function discordAvatarUrl(
  profile: Pick<DiscordOwnerProfile, "id" | "avatar" | "discriminator">,
): string {
  if (profile.avatar) {
    const ext = profile.avatar.startsWith("a_") ? "gif" : "png";
    return `${DISCORD_CDN}/avatars/${profile.id}/${profile.avatar}.${ext}?size=128`;
  }
  const legacy = Number(profile.discriminator ?? "0");
  const index = legacy > 0 ? legacy % 5 : Number((BigInt(profile.id) >> 22n) % 6n);
  return `${DISCORD_CDN}/embed/avatars/${index}.png`;
}

/**
 * Convertit le profil Discord en champs `User` du porteur.
 * Nom affiché Discord s'il existe, sinon le pseudo. L'email n'est gardé que s'il est vérifié.
 */
export function ownerFromDiscordProfile(profile: DiscordOwnerProfile): OwnerFields {
  const name = profile.global_name?.trim() || profile.username;
  return {
    discordId: profile.id,
    name,
    email: profile.verified && profile.email ? profile.email : null,
    avatarUrl: discordAvatarUrl(profile),
  };
}
