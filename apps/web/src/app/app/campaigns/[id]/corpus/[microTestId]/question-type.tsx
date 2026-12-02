import type { QuestionKind } from "@microbeta/core";
import { t } from "@microbeta/i18n";
import {
  CircleCheckIcon,
  ListChecksIcon,
  StarIcon,
  TextIcon,
  ToggleLeftIcon,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<QuestionKind, LucideIcon> = {
  TEXT: TextIcon,
  RATING: StarIcon,
  SINGLE: CircleCheckIcon,
  MULTI: ListChecksIcon,
  YESNO: ToggleLeftIcon,
};

/** Icône et libellé d'un type de question. */
export function QuestionTypeLabel({ type }: { type: QuestionKind }) {
  const Icon = ICONS[type];
  return (
    <span className="inline-flex items-center gap-1">
      <Icon aria-hidden className="size-3.5" />
      {t(`web.questionTypes.${type}`)}
    </span>
  );
}
