import {
  EMAIL_LINK_TTL_DAYS,
  participationPath,
  signParticipationLink,
  signTesterLink,
  testerLinkUrl,
  type ParticipationIntent,
} from "@microbeta/core";
import type { WebLinkConfig } from "../microtest/web-link";

/** Les liens d'un email vers le site, tous signés pour un testeur. */
export interface EmailLinks {
  /** URL publique du site. */
  webUrl: string;
  /** Page « Ma participation », ouverte sur une demande (pause, stop…) ou non. */
  participation(intent?: ParticipationIntent): string;
  /** Page où répondre à ce micro-test. */
  microTest(assignmentId: string): Promise<string>;
}

/** Vrai si le bot peut écrire des liens vers le site : sans eux, un email ne sert à rien. */
export function canLink(config: WebLinkConfig): boolean {
  return Boolean(config.webUrl && config.testerLinkSecret);
}

/**
 * Prépare les liens d'un testeur par email. Sans `PUBLIC_WEB_URL` ou `TESTER_LINK_SECRET`, lève une
 * erreur plutôt que d'envoyer un email sans lien : la tâche échoue et sera réessayée.
 */
export async function emailLinks(
  { webUrl, testerLinkSecret }: WebLinkConfig,
  testerId: string,
  now: Date,
): Promise<EmailLinks> {
  if (!webUrl || !testerLinkSecret) {
    throw new Error(
      "PUBLIC_WEB_URL et TESTER_LINK_SECRET sont nécessaires pour écrire à un testeur par email.",
    );
  }
  const token = await signParticipationLink(testerId, testerLinkSecret, now);
  return {
    webUrl,
    participation: (intent) => `${webUrl}${participationPath(token, intent)}`,
    microTest: async (assignmentId) =>
      testerLinkUrl(
        webUrl,
        await signTesterLink(
          { testerId, assignmentId },
          testerLinkSecret,
          now,
          EMAIL_LINK_TTL_DAYS,
        ),
      ),
  };
}
