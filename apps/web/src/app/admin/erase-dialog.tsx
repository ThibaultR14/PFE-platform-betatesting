"use client";

import { t } from "@microbeta/i18n";
import { Trash2Icon } from "lucide-react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { eraseTesterAction } from "./actions";

const plural = (count: number) => (count === 1 ? "one" : "many");

/** « Tout supprimer » : efface toutes les participations du testeur, après confirmation. */
export function EraseTesterDialog({
  query,
  count,
}: {
  /** L'id Discord ou l'email cherché. */
  query: string;
  count: number;
}) {
  return (
    <ConfirmDialog
      onConfirm={async () => {
        const deleted = await eraseTesterAction(query);
        return deleted > 0
          ? {
              ok: true,
              message: t(`web.admin.erase.deleted.${plural(deleted)}`, { count: deleted }),
            }
          : { ok: false, message: t("web.admin.erase.nothing") };
      }}
      texts={{
        title: t("web.admin.erase.dialogTitle"),
        body: t(`web.admin.erase.dialogBody.${plural(count)}`, { count }),
        confirm: t("web.admin.erase.confirm"),
        cancel: t("web.admin.erase.cancel"),
      }}
      trigger={
        <Button variant="destructive" className="self-start">
          <Trash2Icon aria-hidden />
          {t("web.admin.erase.button")}
        </Button>
      }
    />
  );
}
