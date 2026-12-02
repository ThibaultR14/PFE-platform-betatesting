"use client";

import { t } from "@microbeta/i18n";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function ToastDemo() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        onClick={() => toast.success(t("web.design.sample.toastSuccessMessage"))}
      >
        {t("web.design.sample.toastSuccess")}
      </Button>
      <Button
        variant="outline"
        onClick={() => toast.error(t("web.design.sample.toastErrorMessage"))}
      >
        {t("web.design.sample.toastError")}
      </Button>
    </div>
  );
}
