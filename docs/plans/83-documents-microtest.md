# Plan — #83 W24 · Documents d'un micro-test : liens et fichiers joints (site)

## Objectif

Retour de test : le porteur doit pouvoir donner des documents au testeur avec un micro-test.

## Décisions

- **Schéma** (PR à part, annoncée) : `MicroTestResource` (LINK ou FILE, libellé, position, url ou fichier) et `MicroTestFile` (contenu `bytea`, table à part). Fichiers stockés dans Postgres (voir `decisions.md`).
- **Limites** (`core`) : 10 documents par micro-test ; fichier ≤ 4 Mo ; PDF, PNG, JPEG, WebP, type reconnu à la signature du contenu ; lien en `http(s)` seulement ; libellé 1–120 caractères (nom du fichier par défaut).
- **Porteur** : une section « Documents » sur la page du micro-test (`/corpus/[microTestId]`) : ajouter un lien, ajouter un fichier, retirer, monter / descendre. Le nombre de documents est rappelé sur la carte du micro-test.
- **Testeur** : la page `/t/[token]` liste les documents sous les consignes. Les liens s'ouvrent dans un nouvel onglet (`noopener noreferrer`) ; les fichiers via `/t/[token]/documents/[resourceId]`, qui vérifie le jeton, que le document appartient au micro-test de l'assignment, et que le testeur n'est pas désinscrit.
- **Porteur, fichier** : `/app/campaigns/[id]/documents/[resourceId]`, réservé au propriétaire de la campagne.
- Fichiers servis avec leur type vérifié, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox`, `Cache-Control: private, no-store`.
- Le bot (envoi dans Discord) est #84, piste bot.

## Étapes

1. PR schéma : modèles, migration, SPEC, décision, plan.
2. `core` : `parseResourceLink`, `detectFileType`, `RESOURCE_LIMITS` + tests.
3. `web/server/resources.ts` : ajouter, retirer, réordonner, lire un fichier (porteur, testeur) + tests d'intégration.
4. Section « Documents », routes de fichiers, page testeur, i18n.
5. E2E (lien + PDF visibles et ouvrables depuis la page testeur), `architecture.md`.
