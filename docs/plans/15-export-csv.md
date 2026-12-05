# Plan — #15 W11 · Export CSV

## Objectif

Un bouton « Exporter en CSV » (onglet Réponses) télécharge toutes les réponses de la campagne : une ligne par réponse (testeur, micro-test, question telle que posée, type, version, valeur, canal, date).

## Décisions

- **Format pour Excel en français** (`core/csv.ts`, `toCsv`) : BOM UTF-8 (sinon Excel lit les accents en Windows-1252), séparateur `;` (la virgule est le séparateur décimal en français), fins de ligne CRLF. Une cellule est entre guillemets si elle contient `;`, `"`, un retour à la ligne ou des espaces au bord ; les guillemets sont doublés.
- **Injection de formule** : les réponses libres viennent des testeurs. Une cellule qui commence par `=`, `+`, `-`, `@`, une tabulation ou un retour chariot est préfixée d'une apostrophe, pour qu'Excel l'affiche comme du texte au lieu de l'exécuter (recommandation OWASP « CSV injection »).
- **Lignes** (`core.answerExportRows`) : la question **telle que posée** (`questionSnapshot` : énoncé et version), pas la question actuelle. Valeurs : texte, note (nombre), Oui / Non, choix, plusieurs choix séparés par « | », vide pour une question passée (colonne « Passée » à « oui »). Date à l'heure de Paris, `AAAA-MM-JJ HH:MM`. Ordre : micro-test, question, date. L'email des testeurs n'est pas exporté. Les libellés (en-têtes, Oui/Non, canaux) viennent de `packages/i18n` et sont passés à `core`.
- **Téléchargement** : route `GET /app/campaigns/<id>/export` (protégée comme tout `/app`, et `requireOwner` + filtre sur le porteur), `Content-Disposition: attachment` avec un nom ASCII (`reponses-<campagne>-<date>.csv`) et `filename*` UTF-8.

## Étapes

1. `core/csv.ts` + tests (échappement, BOM, séparateur, injection, lignes d'export).
2. `server/export.ts` + test d'intégration ; route de téléchargement.
3. Bouton dans l'onglet Réponses, i18n ; E2E (téléchargement, contenu).
4. `architecture.md`, `decisions.md`.
