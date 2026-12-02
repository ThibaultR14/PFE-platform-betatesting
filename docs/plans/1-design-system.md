# Plan — #1 S1 · Design system

## Objectif

Les tokens de `docs/design.md` appliqués, shadcn/ui initialisé avec les composants de base, un `StatusBadge` pour les statuts, et une page `/design` qui montre tout.

## Décisions

- shadcn/ui 4 (CLI `shadcn@4.23.1`), base **Radix**, preset Nova, Tailwind v4, composants copiés dans `apps/web/src/components/ui`.
- Tokens en variables CSS (`:root`) exposées à Tailwind par `@theme inline` : `bg-primary`, `text-muted-foreground`, `bg-success/10`…
- `--muted` de shadcn est un fond discret (`#F1F5F9`). Le gris « désinscrit » de `design.md` devient `--neutral`.
- Rayons : `--radius` 8 px (cartes, champs), `rounded-md` 6 px (boutons), badges arrondis.
- Polices Inter et JetBrains Mono par `next/font/google`.
- **Pas de mode sombre dans le MVP** (TODO de `design.md`) : pas de `.dark`, pas de `next-themes`.
- Toast = **Sonner** (le composant Toast de shadcn est remplacé par Sonner).
- `StatusBadge` : correspondance pure `statusDisplay()` (libellé i18n, ton, icône), testée sans DOM. Imports de type seulement depuis `@microbeta/db`, pour ne pas embarquer Prisma côté navigateur.
- TODO non techniques de `design.md` (nom, logo, bot, direction visuelle) : issue de suivi #49.

## Corrections du code généré par shadcn

- `cn` importé depuis le paquet npm `cn` (et ajouté aux dépendances) : remplacé par `@/lib/utils` (clsx + tailwind-merge).
- Texte anglais « Close » dans Dialog : clé i18n `web.ui.close`.
- Sonner branché sur `next-themes` : thème clair fixe.
- Police Geist remplacée par Inter.

## Étapes

1. `shadcn init` puis `add input textarea card badge dialog sonner label`.
2. Corrections ci-dessus, tokens dans `globals.css`, polices dans le layout racine.
3. `StatusBadge` + test unitaire des libellés.
4. Page `/design` + E2E (sections, statuts, dialog, toast).
5. Pages de #5 passées sur `Button` et les tokens.
6. `design.md`, `decisions.md`, issue de suivi.
