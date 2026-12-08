"use client";

import { t } from "@microbeta/i18n";
import { MoonIcon, SunIcon } from "lucide-react";
import { setTheme, useIsDark } from "@/lib/theme";
import { cn } from "@/lib/utils";

/** Interrupteur clair / sombre : un curseur, lune à droite quand le mode sombre est actif. */
export function ThemeToggle({ className }: { className?: string }) {
  const dark = useIsDark();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={t("web.theme.dark")}
      title={dark ? t("web.theme.toLight") : t("web.theme.toDark")}
      onClick={() => setTheme(!dark)}
      data-testid="theme-toggle"
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        dark ? "border-primary bg-primary" : "bg-muted",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "grid size-5 place-items-center rounded-full bg-white text-primary shadow-sm transition-transform motion-reduce:transition-none",
          dark ? "translate-x-[1.375rem]" : "translate-x-0.5",
        )}
      >
        {dark ? <MoonIcon className="size-3" /> : <SunIcon className="size-3" />}
      </span>
    </button>
  );
}

/** Pour les pages sans en-tête (connexion, invitation, page testeur…) : en haut à droite. */
export function CornerThemeToggle() {
  return (
    <div className="fixed top-[max(0.75rem,env(safe-area-inset-top))] right-[max(0.75rem,env(safe-area-inset-right))] z-40">
      <ThemeToggle />
    </div>
  );
}
