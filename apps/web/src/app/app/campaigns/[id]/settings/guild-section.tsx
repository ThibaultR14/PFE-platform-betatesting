import { discordBotInviteUrl, discordChannelUrl } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import { ExternalLinkIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Recruter sur le serveur Discord du porteur (#29) : ajouter le bot, taper `/annonce-campagne` dans
 * un salon. C'est le bot qui enregistre le serveur et le salon à l'annonce ; la page lie au salon.
 */
export function GuildSection({
  applicationId,
  guildId,
  channelId,
  active,
}: {
  /** Application Discord du bot (`AUTH_DISCORD_ID`) : sans elle, pas de lien d'ajout. */
  applicationId: string | null;
  guildId: string | null;
  channelId: string | null;
  active: boolean;
}) {
  const appName = t("app.name");
  const linkClass = "font-medium text-primary-text underline-offset-4 hover:underline";

  return (
    <section className="flex flex-col gap-3" aria-labelledby="guild-title">
      <h2 id="guild-title" className="text-xl font-semibold">
        {t("web.settings.guild.title")}
      </h2>
      <p className="max-w-prose text-sm text-muted-foreground">
        {t("web.settings.guild.hint", { appName })}
      </p>
      <ol className="flex max-w-prose list-decimal flex-col gap-4 pl-5 text-sm">
        <li className="space-y-2">
          <p>{t("web.settings.guild.step1", { appName })}</p>
          {applicationId ? (
            <Button asChild variant="outline">
              <a
                href={discordBotInviteUrl(applicationId)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("web.settings.guild.add", { appName })}
                <ExternalLinkIcon aria-hidden />
              </a>
            </Button>
          ) : null}
        </li>
        <li className="space-y-1">
          <p>
            {t("web.settings.guild.step2")}{" "}
            <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
              /{t("bot.commands.annonce.name")}
            </code>
          </p>
          <p className="text-muted-foreground">{t("web.settings.guild.step2Hint")}</p>
        </li>
      </ol>
      {guildId && channelId ? (
        <p className="text-sm">
          {t("web.settings.guild.published")}{" "}
          <a
            href={discordChannelUrl(guildId, channelId)}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            {t("web.settings.guild.open")}
          </a>
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">{t("web.settings.guild.none")}</p>
      )}
      {active ? null : (
        <p className="text-sm text-muted-foreground">{t("web.settings.invite.notActive")}</p>
      )}
    </section>
  );
}
