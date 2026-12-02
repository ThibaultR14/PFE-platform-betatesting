import type { AssignmentStatus, TesterStatus } from "@microbeta/db";
import { t } from "@microbeta/i18n";

/*
 * Affichage des statuts testeur et assignment : un ton (couleur) et une icône en plus du libellé,
 * jamais la couleur seule (docs/design.md). Imports de type seulement depuis @microbeta/db :
 * ce fichier est aussi chargé côté navigateur, sans le client Prisma.
 */

export type StatusTone = "info" | "success" | "warning" | "danger" | "neutral";

export type StatusIcon =
  | "mail"
  | "play"
  | "pause"
  | "moon"
  | "unplug"
  | "ban"
  | "clock"
  | "send"
  | "loader"
  | "check"
  | "skip";

export interface StatusDisplay {
  label: string;
  tone: StatusTone;
  icon: StatusIcon;
}

export type StatusBadgeProps =
  { kind: "tester"; status: TesterStatus } | { kind: "assignment"; status: AssignmentStatus };

const TESTER: Record<TesterStatus, Omit<StatusDisplay, "label">> = {
  INVITED: { tone: "info", icon: "mail" },
  ACTIVE: { tone: "success", icon: "play" },
  PAUSED: { tone: "warning", icon: "pause" },
  INACTIVE: { tone: "danger", icon: "moon" },
  UNREACHABLE: { tone: "danger", icon: "unplug" },
  OPTED_OUT: { tone: "neutral", icon: "ban" },
};

const ASSIGNMENT: Record<AssignmentStatus, Omit<StatusDisplay, "label">> = {
  SCHEDULED: { tone: "neutral", icon: "clock" },
  SENT: { tone: "info", icon: "send" },
  IN_PROGRESS: { tone: "info", icon: "loader" },
  COMPLETED: { tone: "success", icon: "check" },
  SKIPPED: { tone: "neutral", icon: "skip" },
};

export const TESTER_STATUSES = Object.keys(TESTER) as TesterStatus[];
export const ASSIGNMENT_STATUSES = Object.keys(ASSIGNMENT) as AssignmentStatus[];

/** Libellé, ton et icône d'un statut testeur ou assignment. */
export function statusDisplay(props: StatusBadgeProps): StatusDisplay {
  if (props.kind === "tester") {
    return { ...TESTER[props.status], label: t(`web.status.tester.${props.status}`) };
  }
  return { ...ASSIGNMENT[props.status], label: t(`web.status.assignment.${props.status}`) };
}
