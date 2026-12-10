import { t } from "@microbeta/i18n";
import { PRIVACY_PATH } from "../welcome/message";

export interface FallbackEmailInput {
  testerName: string;
  campaignName: string;
  ownerName: string;
  /** Le micro-test à finir sur le web, avec son lien signé ; `null` s'il n'y en a pas. */
  microTest: { title: string; link: string } | null;
  /** URL publique du site, pour la page de confidentialité ; `null` : ligne omise. */
  webUrl: string | null;
}

/**
 * Email de secours (#30) : qui écrit, pourquoi les messages privés ne passent plus, le lien vers le
 * micro-test en cours, comment revenir sur Discord et comment arrêter. Texte brut.
 */
export function buildFallbackEmail({
  testerName,
  campaignName,
  ownerName,
  microTest,
  webUrl,
}: FallbackEmailInput): { subject: string; text: string } {
  const appName = t("app.name");
  const paragraphs: string[] = [
    t("bot.fallbackEmail.greeting", { testerName }),
    t("bot.fallbackEmail.intro", { appName, campaignName, ownerName }),
    t("bot.fallbackEmail.problem", { appName }),
  ];
  if (microTest) {
    paragraphs.push(
      `${t("bot.fallbackEmail.microTest", { title: microTest.title })}\n${microTest.link}`,
    );
  }
  paragraphs.push(
    [
      t("bot.fallbackEmail.comeBack"),
      t("bot.fallbackEmail.stepOpen", { appName }),
      t("bot.fallbackEmail.stepResume"),
    ].join("\n"),
    t("bot.fallbackEmail.quit"),
  );
  const footer = [t("bot.fallbackEmail.why", { campaignName, appName })];
  if (webUrl) footer.push(t("bot.fallbackEmail.privacy", { url: `${webUrl}${PRIVACY_PATH}` }));
  paragraphs.push(footer.join("\n"));

  return {
    subject: t("bot.fallbackEmail.subject", { campaignName }),
    text: paragraphs.join("\n\n"),
  };
}
