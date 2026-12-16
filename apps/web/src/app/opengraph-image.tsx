import { t } from "@microbeta/i18n";
import { ImageResponse } from "next/og";
import { LOGO_CHECK, LOGO_DROP } from "@/components/logo";

// Image de partage (aperçu d'un lien sur Discord, Slack, réseaux sociaux).
// next/og ne lit pas les variables CSS : couleurs de docs/design.md écrites en clair.
const PRIMARY = "#4F46E5";
const WHITE = "#FFFFFF";

export const alt = t("app.name");
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 56,
        padding: "0 96px",
        background: PRIMARY,
        color: WHITE,
      }}
    >
      <svg width="220" height="220" viewBox="0 0 64 64">
        <path d={LOGO_DROP} fill={WHITE} />
        <path
          d={LOGO_CHECK}
          fill="none"
          stroke={PRIMARY}
          strokeWidth={5.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 700 }}>
        <div style={{ fontSize: 112, fontWeight: 700, letterSpacing: -3, lineHeight: 1 }}>
          {t("app.name")}
        </div>
        <div style={{ fontSize: 40, lineHeight: 1.3, opacity: 0.9, textWrap: "balance" }}>
          {t("app.tagline")}
        </div>
      </div>
    </div>,
    size,
  );
}
