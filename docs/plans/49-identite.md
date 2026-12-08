# Plan — #49 S1b · Identité : nom du produit, logo, nom et avatar du bot

## Objectif

Remplacer le nom provisoire « MicroBeta » par **Pipette** (produit et bot), donner au site un logo, un favicon et une image de partage, fournir l'avatar du bot, et confirmer la direction visuelle.

## Décisions

- **Nom : Pipette**, le même pour le site et le bot. Idée : le plan de test est donné au compte-gouttes. Se dit pareil en anglais (V2). Disponibilité (marque, domaine) non vérifiée : le nom reste changeable, il ne vit qu'à un endroit (`app.name`).
- **Logo** : une goutte pleine indigo avec une coche blanche. Une seule forme, lisible à 16 px. Sur fond indigo (favicon, avatar), la goutte passe en blanc et la coche en indigo.
- **Palette** : l'indigo de #1 est confirmé, rien ne change dans `globals.css`.
- **Les paquets `@microbeta/*` gardent leur nom** : nom technique invisible, le renommer toucherait tout le dépôt.
- Les tests du bot qui passent « MicroBeta » en paramètre ne changent pas : la valeur n'y est qu'une donnée.

## Étapes

1. `packages/i18n` : `app.name` = « Pipette », test mis à jour.
2. `apps/web/src/components/logo.tsx` : `LogoMark` (SVG, décoratif) et `Logo` (marque + nom). Utilisé dans l'en-tête de l'espace porteur, la page d'accueil et la page de connexion.
3. `apps/web/src/app/icon.svg` (favicon) et `opengraph-image.tsx` (1200 × 630, `next/og`, textes depuis i18n).
4. `docs/brand/` : sources SVG (logo, icône) et avatar du bot en PNG 512 × 512, à poser sur le Developer Portal.
5. Docs : `design.md` (section Marque, TODO vide), `decisions.md`, `dev-setup.md` (noms des applications de test, avatar), en-tête de `CLAUDE.md`, `SPEC.md` (question ouverte tranchée).
