import { t } from "@microbeta/i18n";
import { cn } from "@/lib/utils";

/** Tracés du logo (viewBox 0 0 64 64), partagés avec l'image de partage. Voir docs/brand. */
export const LOGO_DROP = "M32 5C32 5 11 29 11 41a21 21 0 0 0 42 0C53 29 32 5 32 5Z";
export const LOGO_CHECK = "M22 42l7 7 13-14";

/** La goutte seule, décorative : le nom du produit est toujours écrit à côté. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={cn("size-6 shrink-0", className)}
    >
      <path d={LOGO_DROP} className="fill-primary" />
      <path
        d={LOGO_CHECK}
        fill="none"
        strokeWidth={5.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary-foreground"
      />
    </svg>
  );
}

/** La goutte suivie du nom du produit. */
export function Logo({ className, markClassName }: { className?: string; markClassName?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold tracking-tight", className)}>
      <LogoMark className={markClassName} />
      {t("app.name")}
    </span>
  );
}
