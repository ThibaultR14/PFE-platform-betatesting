export const DEFAULT_AFTER_SIGN_IN = "/app";

/**
 * Chemin de retour après connexion, pris dans `?callbackUrl=`.
 * Seul un chemin interne est accepté (« /… », pas « //… » ni une URL complète) :
 * sinon la page de connexion servirait de redirection vers un autre site.
 */
export function safeCallbackPath(value: string | string[] | undefined): string {
  const path = Array.isArray(value) ? value[0] : value;
  if (!path || !path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    return DEFAULT_AFTER_SIGN_IN;
  }
  return path;
}
