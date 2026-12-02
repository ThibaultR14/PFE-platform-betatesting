/**
 * Codes d'invitation de campagne (`Campaign.inviteCode`), utilisés dans `/join/[inviteCode]`.
 * Format `XXXX-XXXX`, sans caractères qui se confondent à l'œil ou à la dictée
 * (0/O, 1/I/L, U) : 30 symboles, 30^8 ≈ 6,6·10^11 codes possibles.
 * L'unicité est garantie par la contrainte unique en BDD (nouvel essai en cas de collision).
 */
export const INVITE_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const INVITE_CODE_GROUP_LENGTH = 4;
export const INVITE_CODE_PATTERN = new RegExp(
  `^[${INVITE_CODE_ALPHABET}]{${INVITE_CODE_GROUP_LENGTH}}-[${INVITE_CODE_ALPHABET}]{${INVITE_CODE_GROUP_LENGTH}}$`,
);

/** Remplit le tableau d'octets aléatoires (par défaut : générateur cryptographique). */
export type RandomBytes = (bytes: Uint8Array<ArrayBuffer>) => Uint8Array<ArrayBuffer>;

const cryptoRandom: RandomBytes = (bytes) => crypto.getRandomValues(bytes);

// Plus grand multiple de la taille de l'alphabet sous 256 : au-delà, l'octet est rejeté
// pour que chaque symbole ait la même probabilité (pas de biais du modulo).
const LIMIT = 256 - (256 % INVITE_CODE_ALPHABET.length);

/** Un nouveau code d'invitation, ex. `K7QM-3XZP`. */
export function generateInviteCode(random: RandomBytes = cryptoRandom): string {
  const length = INVITE_CODE_GROUP_LENGTH * 2;
  const symbols: string[] = [];
  const buffer = new Uint8Array(16);
  while (symbols.length < length) {
    for (const byte of random(buffer)) {
      if (byte < LIMIT) {
        symbols.push(INVITE_CODE_ALPHABET.charAt(byte % INVITE_CODE_ALPHABET.length));
        if (symbols.length === length) break;
      }
    }
  }
  return `${symbols.slice(0, INVITE_CODE_GROUP_LENGTH).join("")}-${symbols.slice(INVITE_CODE_GROUP_LENGTH).join("")}`;
}

/** Vrai si `value` a le format d'un code d'invitation (majuscules). */
export function isInviteCode(value: string): boolean {
  return INVITE_CODE_PATTERN.test(value);
}
