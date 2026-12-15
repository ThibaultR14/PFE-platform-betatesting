import { jwtVerify, errors, SignJWT } from "jose";
import { assertTesterLinkSecret, testerLinkKey } from "./tester-link";

/*
 * Page « Ma participation » d'un testeur par email (#107) : `/participation/<jeton>`. Elle remplace
 * les boutons que le bot met sous ses messages Discord : accord, pause, reprise, stop, question au
 * porteur, micro-test en cours.
 *
 * Le bot signe le lien et le met dans chaque mail, le site le vérifie (`TESTER_LINK_SECRET`). Le
 * jeton désigne un testeur. Son audience n'est pas celle des liens `/t/` : l'un ne vaut pas l'autre.
 */

/** Chemin de la page, suivi du jeton. */
export const PARTICIPATION_PATH = "/participation";

/**
 * Durée de validité des liens envoyés par email, ceux vers un micro-test compris. Sur Discord les
 * boutons ne périment pas ; ici le lien est le seul moyen de répondre et de se désinscrire, et un
 * mail peut être ouvert bien après son envoi.
 */
export const EMAIL_LINK_TTL_DAYS = 180;

const AUDIENCE = "tester-participation";
const ALGORITHM = "HS256";
const DAY_MS = 24 * 60 * 60 * 1000;

/** Ce qu'un lien de mail demande : la page s'ouvre sur la confirmation correspondante. */
export const PARTICIPATION_INTENTS = ["pause", "resume", "question", "stop"] as const;
export type ParticipationIntent = (typeof PARTICIPATION_INTENTS)[number];

/** Paramètre d'URL qui porte l'intention. */
export const PARTICIPATION_INTENT_PARAM = "action";

export function parseParticipationIntent(value: unknown): ParticipationIntent | null {
  return PARTICIPATION_INTENTS.find((intent) => intent === value) ?? null;
}

export async function signParticipationLink(
  testerId: string,
  secret: string,
  now: Date = new Date(),
): Promise<string> {
  assertTesterLinkSecret(secret);
  return new SignJWT({})
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(testerId)
    .setAudience(AUDIENCE)
    .setIssuedAt(now)
    .setExpirationTime(new Date(now.getTime() + EMAIL_LINK_TTL_DAYS * DAY_MS))
    .sign(testerLinkKey(secret));
}

/** L'id du testeur, ou `null` si le jeton est expiré, modifié ou signé pour un autre usage. */
export async function verifyParticipationLink(
  token: string,
  secret: string,
  now: Date = new Date(),
): Promise<string | null> {
  assertTesterLinkSecret(secret);
  try {
    const { payload } = await jwtVerify(token, testerLinkKey(secret), {
      algorithms: [ALGORITHM],
      audience: AUDIENCE,
      currentDate: now,
      requiredClaims: ["sub", "exp"],
    });
    return payload.sub || null;
  } catch (error) {
    if (error instanceof errors.JOSEError) return null;
    throw error;
  }
}

/** Chemin de la page sur le site, avec l'intention s'il y en a une. */
export function participationPath(token: string, intent?: ParticipationIntent): string {
  const path = `${PARTICIPATION_PATH}/${token}`;
  return intent ? `${path}?${PARTICIPATION_INTENT_PARAM}=${intent}` : path;
}
