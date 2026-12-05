"use client";

import { t } from "@microbeta/i18n";
import { CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Lien d'invitation de la campagne, à copier. */
export function InviteLink({ url }: { url: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Input
        readOnly
        value={url}
        aria-label={t("web.settings.invite.label")}
        className="max-w-md font-mono text-sm"
        onFocus={(event) => event.currentTarget.select()}
      />
      <Button
        type="button"
        variant="outline"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          toast.success(t("web.settings.invite.copied"));
        }}
      >
        <CopyIcon aria-hidden />
        {t("web.settings.invite.copy")}
      </Button>
    </div>
  );
}
