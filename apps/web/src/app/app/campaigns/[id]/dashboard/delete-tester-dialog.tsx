"use client";

import { t } from "@microbeta/i18n";
import { Trash2Icon } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { deleteTesterAction } from "./actions";

/** Bouton « Supprimer les données » d'une ligne de la matrice, avec confirmation (RGPD). */
export function DeleteTesterDialog({
  campaignId,
  tester,
}: {
  campaignId: string;
  tester: { id: string; displayName: string };
}) {
  const name = tester.displayName;
  return (
    <ConfirmDialog
      onConfirm={async () => {
        const outcome = await deleteTesterAction(campaignId, tester.id);
        return outcome === "deleted"
          ? { ok: true, message: t("web.dashboard.deleteTester.deleted", { name }) }
          : { ok: false, message: t("web.dashboard.deleteTester.notFound") };
      }}
      texts={{
        title: t("web.dashboard.deleteTester.title", { name }),
        body: t("web.dashboard.deleteTester.body"),
        confirm: t("web.dashboard.deleteTester.confirm"),
        cancel: t("web.dashboard.deleteTester.cancel"),
      }}
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t("web.dashboard.deleteTester.label", { name })}
          title={t("web.dashboard.deleteTester.button")}
          className="text-muted-foreground hover:text-destructive-text"
        >
          <Trash2Icon aria-hidden />
        </Button>
      }
    />
  );
}
