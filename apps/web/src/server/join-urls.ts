import "server-only";

/** URL de retour de Discord après l'autorisation du testeur (à déclarer dans le portail Discord). */
export function joinCallbackUrl(requestOrigin: string, env: NodeJS.ProcessEnv = process.env) {
  const base = env.AUTH_URL || requestOrigin;
  return new URL("/join/callback", base).toString();
}

/** Page d'invitation d'une campagne, avec l'issue éventuelle (`?etat=`). */
export function joinPagePath(inviteCode: string, outcome?: string) {
  const path = `/join/${encodeURIComponent(inviteCode)}`;
  return outcome ? `${path}?etat=${encodeURIComponent(outcome)}` : path;
}
