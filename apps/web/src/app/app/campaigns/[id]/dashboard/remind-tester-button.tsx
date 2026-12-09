"use client";

import { t } from "@microbeta/i18n";
import { BellRingIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { remindTesterAction } from "./actions";

/**
 * Bouton « Relancer maintenant » d'une ligne de la matrice (#26) : la relance suivante part tout
 * de suite. Pas de confirmation (rien d'irréversible) : une notification dit ce qui s'est passé,
 * puis la page est relue.
 */
export function RemindTesterButton({
  campaignId,
  tester,
}: {
  campaignId: string;
  tester: { id: string; displayName: string };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const name = tester.displayName;

  function remind() {
    startTransition(async () => {
      const outcome = await remindTesterAction(campaignId, tester.id);
      switch (outcome.status) {
        case "sent":
          toast.success(t("web.dashboard.remind.sent", { name }));
          break;
        case "notFound":
          toast.error(t("web.dashboard.remind.notFound"));
          break;
        case "failed":
          toast.error(t("web.dashboard.remind.error"));
          break;
        default:
          toast.error(t(`web.dashboard.remind.${outcome.status}`, { name }));
      }
      router.refresh();
    });
  }

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={remind}
      disabled={pending}
      aria-label={t("web.dashboard.remind.label", { name })}
      title={t("web.dashboard.remind.button")}
      className="text-muted-foreground hover:text-foreground"
      data-testid="remind-tester"
    >
      <BellRingIcon aria-hidden />
    </Button>
  );
}
