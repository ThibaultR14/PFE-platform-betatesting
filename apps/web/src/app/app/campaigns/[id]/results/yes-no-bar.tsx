import { sharePercent } from "@microbeta/core";
import { t } from "@microbeta/i18n";

/**
 * Oui / Non : une barre empilée unique de 28 px (docs/design.md). Couleurs validées par le script
 * de la compétence dataviz : Oui = indigo primaire, Non = rose (pas une couleur de statut).
 * La part est écrite dans le bloc s'il a la place ; la légende et le tableau portent le reste.
 */
const PARTS = [
  { key: "yes", color: "bg-[#4F46E5]" },
  { key: "no", color: "bg-[#DB2777]" },
] as const;

/** En dessous de cette part, le bloc est trop étroit pour son pourcentage. */
const MIN_LABEL_SHARE = 12;

export function YesNoBar({ yes, no }: { yes: number; no: number }) {
  const total = yes + no;
  const values = { yes, no };
  return (
    <div className="flex flex-col gap-2" aria-hidden>
      <div className="flex h-7 w-full gap-0.5">
        {PARTS.map(({ key, color }) => {
          const share = sharePercent(values[key], total);
          if (values[key] === 0) return null;
          return (
            <div
              key={key}
              className={`flex items-center rounded px-2 text-xs font-medium text-white ${color}`}
              style={{ flexGrow: values[key], flexBasis: 0 }}
              title={`${t(`web.results.${key}`)} : ${t("web.results.valueLabel", { count: values[key], percent: share })}`}
            >
              {share >= MIN_LABEL_SHARE ? `${share} %` : null}
            </div>
          );
        })}
      </div>
      <ul className="flex gap-4 text-xs">
        {PARTS.map(({ key, color }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-sm ${color}`} />
            {t(`web.results.${key}`)} · {values[key]}
          </li>
        ))}
      </ul>
    </div>
  );
}
