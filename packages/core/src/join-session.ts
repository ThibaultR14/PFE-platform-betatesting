import { EncryptJWT, errors, jwtDecrypt } from "jose";

/*
 * Session courte d'un testeur sur la page d'invitation (`/join/<code>`), entre le retour de
 * Discord et son accord. Elle contient le jeton d'accès Discord (pour `guilds.join`) : le cookie
 * est donc **chiffré** (JWE, A256GCM), pas seulement signé. Rien de tout ça n'est écrit en base.
 */

/** Durée de la session : le temps de lire la page et d'accepter. */
export const JOIN_SESSION_TTL_MINUTES = 15;
/** Nom du cookie (httpOnly, limité au chemin `/join`). */
export const JOIN_SESSION_COOKIE = "mb_join";
/** Cookie qui garde le `state` OAuth entre le départ vers Discord et le retour. */
export const JOIN_STATE_COOKIE = "mb_join_state";

const AUDIENCE = "join-session";
const MINUTE_MS = 60_000;

export interface JoinSession {
  discordUserId: string;
  displayName: string;
  accessToken: string;
  /** Code d'invitation de la campagne : une session ne vaut que pour celle-ci. */
  inviteCode: string;
}

/** Clé de 256 bits dérivée du secret du site (`AUTH_SECRET`), réservée à cet usage. */
async function key(secret: string): Promise<Uint8Array> {
  if (secret.length < 16) throw new Error("Secret de session d'invitation trop court.");
  // Web Crypto (et pas node:crypto) : `core` est aussi importé par des composants client.
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${AUDIENCE}:${secret}`),
  );
  return new Uint8Array(digest);
}

export async function sealJoinSession(
  session: JoinSession,
  secret: string,
  now: Date = new Date(),
): Promise<string> {
  return new EncryptJWT({
    name: session.displayName,
    at: session.accessToken,
    code: session.inviteCode,
  })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" })
    .setSubject(session.discordUserId)
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(new Date(now.getTime() + JOIN_SESSION_TTL_MINUTES * MINUTE_MS))
    .encrypt(await key(secret));
}

/** La session, ou `null` si le cookie est absent, expiré, modifié ou chiffré avec un autre secret. */
export async function openJoinSession(
  token: string | undefined,
  secret: string,
  now: Date = new Date(),
): Promise<JoinSession | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtDecrypt(token, await key(secret), {
      audience: AUDIENCE,
      currentDate: now,
      requiredClaims: ["sub", "exp"],
    });
    const { sub, name, at, code } = payload;
    if (
      typeof sub !== "string" ||
      !sub ||
      typeof name !== "string" ||
      typeof at !== "string" ||
      !at ||
      typeof code !== "string" ||
      !code
    ) {
      return null;
    }
    return { discordUserId: sub, displayName: name, accessToken: at, inviteCode: code };
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}
