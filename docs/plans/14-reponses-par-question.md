# Plan — #14 W10 · Tableau de bord : réponses par question

## Objectif

Un onglet **Réponses** : pour chaque micro-test, chaque question avec ses résultats. Notes : moyenne et répartition ; choix : barres ; oui/non : barre empilée ; texte : liste paginée. Une question modifiée en cours de campagne montre une série de résultats par version.

## Décisions

- **Agrégation dans `core`** (`core/results.ts`), sur `Answer.questionSnapshot` (la question telle que posée), **version par version** (`resultsByVersion`) : jamais de mélange entre deux énoncés ou deux listes de choix. Chaque version garde ses propres choix ; une valeur hors des choix (donnée ancienne) est ajoutée à la fin plutôt que perdue. Les questions passées (`null`) sont comptées à part ; les pourcentages se calculent sur les réponses avec une valeur. MULTI : pourcentage par choix sur le nombre de répondants (la somme peut dépasser 100 %).
- **Graphiques** (docs/design.md, compétence dataviz) avec **Recharts**, composants client :
  - RATING : barres horizontales 1 → 5, une seule série (indigo primaire), valeur au bout de la barre, moyenne en grand au-dessus ;
  - SINGLE / MULTI : barres horizontales, une par choix, dans l'ordre affiché au testeur, même série ;
  - YESNO : une barre empilée unique (HTML, pas Recharts : une seule ligne), Oui indigo `#4F46E5`, Non rose `#DB2777`, part écrite dans chaque bloc, légende. Paire validée par `validate_palette.js` (5 contrôles passés) ; le gris ardoise échouait (se lit comme « absent »), teal et orange évités (proches des couleurs de statut succès / alerte) ;
  - TEXT : liste, 10 par page, les plus récentes d'abord.
  - Barres ≤ 24 px, extrémité arrondie 4 px, grille fine, texte en couleurs de texte (jamais la couleur de la série), infobulle au survol, **tableau des valeurs** pour les lecteurs d'écran.
- **Données** (`server/results.ts`) : micro-tests (actifs, puis archivés qui ont des réponses), questions (actives, puis archivées avec réponses), réponses. Rien d'une campagne d'un autre porteur.

## Étapes

1. `core/results.ts` + tests (chaque type, versions).
2. `server/results.ts` + test d'intégration (versions, propriétaire).
3. Onglet Réponses, graphiques Recharts, barre oui/non, liste paginée, i18n.
4. E2E : chaque type affiché, versions distinguées, pagination.
5. `design.md` (graphiques, couleurs oui/non), `architecture.md`, `decisions.md`.
