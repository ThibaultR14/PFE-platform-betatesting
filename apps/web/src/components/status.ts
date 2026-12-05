import type { AssignmentStatus, CampaignStatus, TesterStatus } from "@microbeta/db";
import { t } from "@microbeta/i18n";

/*
 * Affichage des statuts testeur, assignment et campagne : un ton (couleur) et une icône en plus du libellé,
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
  | "skip"
  | "pencil"
  | "flag"
  | "alarm";

export interface StatusDisplay {
  label: string;
  tone: StatusTone;
  icon: StatusIcon;
}

export type StatusBadgeProps =
  | { kind: "tester"; status: TesterStatus }
  | { kind: "assignment"; status: AssignmentStatus }
  | { kind: "campaign"; status: CampaignStatus }
  /** « En retard » : calculé (`core.isLate`), pas un statut enregistré. */
  | { kind: "late" };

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

const CAMPAIGN: Record<CampaignStatus, Omit<StatusDisplay, "label">> = {
  DRAFT: { tone: "neutral", icon: "pencil" },
  ACTIVE: { tone: "success", icon: "play" },
  PAUSED: { tone: "warning", icon: "pause" },
  DONE: { tone: "neutral", icon: "flag" },
};

export const TESTER_STATUSES = Object.keys(TESTER) as TesterStatus[];
export const ASSIGNMENT_STATUSES = Object.keys(ASSIGNMENT) as AssignmentStatus[];
export const CAMPAIGN_STATUSES = Object.keys(CAMPAIGN) as CampaignStatus[];

/** Libellé, ton et icône d'un statut testeur, assignment ou campagne. */
export function statusDisplay(props: StatusBadgeProps): StatusDisplay {
  if (props.kind === "late") {
    return { tone: "warning", icon: "alarm", label: t("web.status.late") };
  }
  if (props.kind === "tester") {
    return { ...TESTER[props.status], label: t(`web.status.tester.${props.status}`) };
  }
  if (props.kind === "assignment") {
    return { ...ASSIGNMENT[props.status], label: t(`web.status.assignment.${props.status}`) };
  }
  return { ...CAMPAIGN[props.status], label: t(`web.status.campaign.${props.status}`) };
}
