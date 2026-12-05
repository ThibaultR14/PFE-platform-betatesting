"use client";

import { t } from "@microbeta/i18n";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { formatTime } from "@/lib/format";

/** Délai entre deux actualisations du tableau de bord (SPEC : ~30 s). */
export const REFRESH_INTERVAL_MS = 30_000;

/**
 * Recharge les données de la page (composants serveur) toutes les 30 s, seulement quand l'onglet
 * du navigateur est visible, et tout de suite quand il le redevient. Affiche l'heure des données.
 */
export function AutoRefresh({ renderedAt }: { renderedAt: string }) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      timer = setInterval(() => router.refresh(), REFRESH_INTERVAL_MS);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
        start();
      } else {
        clearInterval(timer);
      }
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router]);

  return (
    <p className="text-xs text-muted-foreground" data-testid="dashboard-updated">
      {t("web.dashboard.refresh.updated", { time: formatTime(new Date(renderedAt)) })} ·{" "}
      {t("web.dashboard.refresh.auto")}
    </p>
  );
}
