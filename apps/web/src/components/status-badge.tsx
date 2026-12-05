import {
  AlarmClockIcon,
  BanIcon,
  CheckIcon,
  FlagIcon,
  ClockIcon,
  Loader2Icon,
  MailIcon,
  MoonIcon,
  PauseIcon,
  PencilIcon,
  PlayIcon,
  SendIcon,
  SkipForwardIcon,
  UnplugIcon,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { statusDisplay, type StatusBadgeProps, type StatusIcon, type StatusTone } from "./status";

const ICONS: Record<StatusIcon, LucideIcon> = {
  mail: MailIcon,
  play: PlayIcon,
  pause: PauseIcon,
  moon: MoonIcon,
  unplug: UnplugIcon,
  ban: BanIcon,
  clock: ClockIcon,
  send: SendIcon,
  loader: Loader2Icon,
  check: CheckIcon,
  skip: SkipForwardIcon,
  pencil: PencilIcon,
  flag: FlagIcon,
  alarm: AlarmClockIcon,
};

// Fond teinté avec le token, texte plus foncé que le token pour un contraste AA sur 12 px.
const TONES: Record<StatusTone, string> = {
  info: "bg-primary/10 text-indigo-700 border-primary/20",
  success: "bg-success/10 text-green-700 border-success/20",
  warning: "bg-warning/10 text-amber-700 border-warning/20",
  danger: "bg-destructive/10 text-red-700 border-destructive/20",
  neutral: "bg-neutral/15 text-slate-600 border-neutral/30",
};

/** Badge de statut testeur, assignment ou campagne : couleur, icône et libellé. */
export function StatusBadge({ className, ...props }: StatusBadgeProps & { className?: string }) {
  const { label, tone, icon } = statusDisplay(props);
  const Icon = ICONS[icon];
  return (
    <span
      data-slot="status-badge"
      data-tone={tone}
      className={cn(
        "inline-flex h-6 w-fit shrink-0 items-center gap-1 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {label}
    </span>
  );
}
