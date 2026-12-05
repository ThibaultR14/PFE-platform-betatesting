"use client";

import {
  Bar,
  BarChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";

export interface BarDatum {
  label: string;
  count: number;
  /** Texte au bout de la barre et dans l'infobulle, ex. « 3 (60 %) ». */
  valueText: string;
}

/** Hauteur d'une ligne : barre de 20 px (≤ 24 px, docs dataviz) et 16 px d'air. */
const ROW = 36;
const LABEL_WIDTH = 168;
const LABEL_MAX_CHARS = 24;

function shorten(label: string) {
  return label.length > LABEL_MAX_CHARS ? `${label.slice(0, LABEL_MAX_CHARS - 1)}…` : label;
}

/** Libellé de l'axe : raccourci s'il est long, en entier au survol (`<title>`) et dans le tableau. */
function CategoryTick({ x, y, payload }: { x?: number; y?: number; payload?: { value: string } }) {
  const label = payload?.value ?? "";
  return (
    <text x={x} y={y} dy={4} textAnchor="end" fill="var(--foreground)" fontSize={13}>
      <title>{label}</title>
      {shorten(label)}
    </text>
  );
}

function BarTooltip({ active, payload }: Partial<TooltipContentProps<number, string>>) {
  const datum = payload?.[0]?.payload as BarDatum | undefined;
  if (!active || !datum) return null;
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-xs shadow-sm">
      <p className="font-medium">{datum.label}</p>
      <p className="text-muted-foreground">{datum.valueText}</p>
    </div>
  );
}

/**
 * Barres horizontales d'une seule série (notes, choix) : une barre par catégorie, dans l'ordre
 * donné, valeur au bout. Décoratif pour les lecteurs d'écran (`aria-hidden`) : le tableau des
 * valeurs, rendu à côté, porte les données.
 */
export function HorizontalBars({ data }: { data: BarDatum[] }) {
  return (
    <div aria-hidden className="w-full" style={{ height: data.length * ROW }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 80, bottom: 0, left: 0 }}>
          <XAxis type="number" hide allowDecimals={false} domain={[0, "dataMax"]} />
          <YAxis
            type="category"
            dataKey="label"
            width={LABEL_WIDTH}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            tick={<CategoryTick />}
            interval={0}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            content={<BarTooltip />}
            isAnimationActive={false}
          />
          <Bar
            dataKey="count"
            fill="var(--primary)"
            barSize={20}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
          >
            <LabelList
              dataKey="valueText"
              position="right"
              fill="var(--muted-foreground)"
              fontSize={12}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
