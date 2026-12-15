# Design system

> Appliqué depuis l'issue #1 : tokens dans `apps/web/src/app/globals.css`, composants dans `apps/web/src/components`, vitrine sur **`/design`**. Nom, logo et direction visuelle confirmés dans #49 (section Marque).

## Marque

- **Nom : Pipette**, pour le site comme pour le bot Discord. L'idée : le plan de test est donné au compte-gouttes. Il ne s'écrit qu'à un endroit, `app.name` dans `packages/i18n` (les paquets gardent leur nom technique `@microbeta/*`).
- **Logo** : une goutte pleine en primaire avec une coche en blanc (`components/logo.tsx` : `<Logo />` pour la goutte et le nom, `<LogoMark />` pour la goutte seule, décorative). Sur fond primaire (favicon, avatar, image de partage), la goutte passe en blanc et la coche en primaire. Pas d'autre variante, pas de dégradé.
- **Fichiers** : `apps/web/src/app/icon.svg` (favicon), `apps/web/src/app/opengraph-image.tsx` (image de partage 1200 × 630), et dans `docs/brand/` les sources SVG et `bot-avatar.png` (512 × 512) à poser sur le Developer Portal.
- **Direction visuelle confirmée** : la palette indigo ci-dessous ne change pas.

## Principes

- **Clair et rassurant** : le porteur doit voir d'un coup d'œil où en est sa campagne.
- **Dense mais aéré** : le tableau de bord contient beaucoup de données, donc une hiérarchie typographique nette.
- **Mobile d'abord pour les pages testeur** (page web de secours), bureau d'abord pour le porteur.

## Palette

| Rôle                          | Token                | Valeur proposée              |
| ----------------------------- | -------------------- | ---------------------------- |
| Primaire                      | `--primary`          | `#4F46E5` (indigo 600)       |
| Primaire survol               | `--primary-hover`    | `#4338CA`                    |
| Fond                          | `--background`       | `#FFFFFF` / sombre `#0B0B12` |
| Surface                       | `--card`             | `#F8FAFC` / sombre `#151522` |
| Texte                         | `--foreground`       | `#0F172A` / sombre `#E2E8F0` |
| Texte secondaire              | `--muted-foreground` | `#64748B`                    |
| Succès (complété)             | `--success`          | `#16A34A`                    |
| Alerte (en retard)            | `--warning`          | `#D97706`                    |
| Danger (inactif, injoignable) | `--destructive`      | `#DC2626`                    |
| Neutre (désinscrit)           | `--neutral`          | `#94A3B8`                    |

Fonds discrets de shadcn/ui (`--secondary`, `--muted`, `--accent`) : `#F1F5F9`. Bordures (`--border`, `--input`) : `#E2E8F0`. Focus (`--ring`) : la couleur primaire.

### Thèmes clair et sombre (#73)

**Sombre par défaut**, clair au choix avec l'interrupteur `ThemeToggle` (en-têtes de l'accueil et de l'espace porteur, coin haut droit des autres pages). Valeurs sombres : celles du tableau, plus `--secondary` / `--muted` `#1E1E2E`, `--accent` `#23233A`, `--border` `#2A2A3C`, `--input` `#33334A`, `--ring` `#818CF8`, états plus clairs (`#22C55E`, `#F59E0B`, `#EF4444`). L'indigo des aplats (`--primary`) ne change pas : un texte blanc dessus reste AA.

Le **texte coloré** passe toujours par un token `*-text` (`text-primary-text`, `text-destructive-text`…), jamais par `text-primary` ni une couleur Tailwind (`text-red-700`) : plus foncé que le token en clair, plus clair en sombre, AA en 12 px dans les deux thèmes.

| Token                | Clair     | Sombre    |
| -------------------- | --------- | --------- |
| `--primary-text`     | `#4F46E5` | `#A5B4FC` |
| `--success-text`     | `#15803D` | `#4ADE80` |
| `--warning-text`     | `#B45309` | `#FBBF24` |
| `--destructive-text` | `#B91C1C` | `#F87171` |
| `--neutral-text`     | `#475569` | `#94A3B8` |

Le variant `dark:` de Tailwind suit la classe `dark` de `<html>`, pas le réglage du système.

Les statuts testeur ont toujours une couleur **et** une icône ou un libellé, jamais la couleur seule (accessibilité).

## Typographie

- Police : **Inter** (UI), **JetBrains Mono** (codes d'invitation, identifiants), servies par `next/font` (classes `font-sans`, `font-mono`).
- Échelle : 12 / 14 (corps) / 16 / 20 / 24 / 30 px. Interlignage de 1,5 pour le corps.
- Graisses : 400 corps, 500 libellés, 600 titres.

## Espacements et formes

- Grille de 4 px. Espacements utilisés : 4, 8, 12, 16, 24, 32, 48.
- Rayon : 8 px (cartes, inputs), 6 px (boutons), arrondi complet (badges de statut).
- Ombres : une seule, discrète (`shadow-sm`) sur les cartes.

## Composants de base (shadcn/ui)

Installés (#1) : Button, Input, Textarea, Label, Card, Badge, Dialog, Toast (Sonner). Toast se dit **Sonner** dans shadcn/ui : `toast.success(…)` depuis un composant client, le `<Toaster />` est dans le layout racine.

À ajouter au besoin (`pnpm dlx shadcn@latest add <nom>` dans `apps/web`, puis remplacer tout texte anglais par une clé i18n) : Select, Checkbox, Dialog, DropdownMenu, Tabs, Table, Badge (statuts), Card, Toast, Skeleton, Progress, Tooltip.

Composants métier à créer :

- `StatusBadge` (fait, #1) : `<StatusBadge kind="tester" status={tester.status} />` ou `kind="assignment"`. Couleur, icône et libellé. Le texte du badge est plus foncé que le token (contraste AA en 12 px) ;
- `QuestionEditor` (fait, #8) : fenêtre de question (`apps/web/src/app/app/campaigns/[id]/corpus/[microTestId]`), `<select>` natif pour le type, éditeur de choix (2 à 25), case « obligatoire ». Les listes réordonnables passent par `components/sortable-list.tsx`, les confirmations de suppression par `components/remove-dialog.tsx` ;
- `MicroTestBuilder` (fait, #82) : page de création d'un micro-test (`corpus/nouveau`). Modèles de départ en cartes à choix unique (`role="radio"`), une carte par question avec son format (`<select>` natif), monter / descendre / retirer par boutons (pas de glisser-déposer : la liste est courte et se manipule au clavier), une rangée de boutons « ajouter » par format, la banque dans une fenêtre ;
- `MicroTestCard` (fait, #7) : carte déplaçable du corpus (`apps/web/src/app/app/campaigns/[id]/corpus`). Glisser-déposer avec `@dnd-kit` : poignée dédiée (pas toute la carte), déplacement au clavier (Espace, flèches, Espace), annonces en français pour les lecteurs d'écran (`web.corpus.dnd`) ;
- `RatingChart` ;
- `ProgressMatrix` (fait, #13) : tableau HTML testeurs × micro-tests (`apps/web/src/app/app/campaigns/[id]/dashboard`). Colonne testeur collée à gauche avec son `StatusBadge`, une case par micro-test avec le `StatusBadge` d'envoi, `<StatusBadge kind="late" />` (« En retard », ton alerte, icône réveil) ou un tiret (« Pas encore attribué » pour les lecteurs d'écran). Défilement horizontal au-delà de la largeur. Au-dessus : taux de complétion, compteurs par statut testeur, nombre de retards ;
- `QuotaMeter` (fait, #19, `components/quota.tsx`) : libellé, « 3 sur 10 », jauge de 8 px (`role="meter"`) en primaire, **orange** (`--warning`) quand la limite est atteinte, avec une phrase courte et, pour un porteur Gratuit, le lien « Voir l'offre Pro ». `QuotaReached` : encadré d'alerte orange (pas rouge : ce n'est pas une erreur) pour une action refusée, même lien.

## Graphiques

Recharts, avec la palette ci-dessus. Notes de 1 à 5 en barres horizontales, choix en barres, oui/non en barre empilée unique.

Appliqué dans l'onglet Réponses (#14, `apps/web/src/app/app/campaigns/[id]/results`) :

- **Barres horizontales** (`HorizontalBars`, notes et choix) : une seule série en primaire (`--primary`), barres de 20 px (24 au plus), extrémité arrondie de 4 px, valeur au bout (« 3 (60 %) ») en texte secondaire, pas d'axe des valeurs (chaque barre est étiquetée), infobulle au survol. Pas de légende : une seule série, le titre de la question la nomme.
- **Oui / Non** (`YesNoBar`) : barre empilée de 28 px, Oui `#4F46E5` (primaire), Non `#DB2777` (rose), 2 px d'écart entre les blocs, part écrite en blanc dans le bloc s'il a la place (≥ 12 %), légende dessous. Paire validée par le script de la compétence dataviz (luminosité, chroma, daltonisme, vision normale, contraste) ; le gris ardoise échouait (se lit comme « absent ») ; vert et orange évités (couleurs de statut).
- **Texte libre** : liste, 10 par page, les plus récentes d'abord.
- Les graphiques sont `aria-hidden` : un tableau (réponse, nombre, part) les accompagne pour les lecteurs d'écran.

## Ton des textes

- **Tutoiement côté testeur** dans le bot et dans ses emails (« Salut ! Je suis le bot de test de _Nom produit_ »). C'est court, sympa, et ça n'est jamais insistant dans les relances.
- **Vouvoiement sur le site**, pages testeur comprises, ton professionnel et direct.
- Des verbes d'action sur les boutons (« Générer le corpus », « Lancer la campagne »).
- Les messages d'erreur disent quoi faire (« Le testeur a fermé ses MP. On lui a envoyé le lien par email. »).
- Tous les textes passent par `packages/i18n`.

## TODO

Rien en attente. Tranché dans #1 : palette par défaut ci-dessus appliquée. Tranché dans #73 : mode sombre, par défaut. Tranché dans #49 : nom, logo, bot et direction visuelle (section Marque).
