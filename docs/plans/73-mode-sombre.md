# Plan — #73 W19 · Mode sombre, par défaut

## Objectif

Thème sombre par défaut, interrupteur clair / sombre sur toutes les pages, choix retenu sans flash au chargement, contraste AA dans les deux thèmes.

## Décisions

- Classe `dark` sur `<html>` au rendu ; script dans `<head>` qui l'enlève avant l'affichage si `localStorage["pipette-theme"] === "light"`. Pas de cookie : les pages restent statiques.
- Variant Tailwind `dark:` lié à la classe (`@custom-variant`).
- Tokens sombres dans `globals.css` (valeurs de `docs/design.md`), et tokens de texte coloré `*-text` par thème ; remplacement des couleurs Tailwind en dur (`text-red-700`, `text-amber-700`…) et de `text-primary` (illisible en petit sur fond sombre).
- `ThemeToggle` (`role="switch"`) dans les en-têtes, `CornerThemeToggle` sur les pages sans en-tête. Sonner suit le thème.

## Étapes

1. `globals.css` : variant, tokens sombres, tokens `*-text`.
2. `lib/theme-script.ts`, `lib/theme.ts`, `components/theme-toggle.tsx`, layout racine.
3. Remplacement des couleurs en dur, Sonner, voile des fenêtres.
4. E2E `theme.spec.ts` ; captures des pages principales dans les deux thèmes.
5. `design.md`, `decisions.md`.
