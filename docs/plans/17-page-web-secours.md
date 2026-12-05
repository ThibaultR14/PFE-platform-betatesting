# Plan — #17 W13 · Page web de secours `/t/[token]`

## Objectif

Le bot envoie avec chaque micro-test un lien « Répondre sur le web » (`/t/<jeton>`, déjà signé par le bot, #24). La page, pensée d'abord pour mobile, permet de répondre à tout le micro-test d'un coup. Les réponses sont enregistrées comme celles de Discord (canal `WEB`), et la fin du micro-test planifie le suivant exactement comme dans le chat.

## Décisions

- **Jeton** : `core.verifyTesterLink` avec `TESTER_LINK_SECRET` (le même que le bot). Expiré, modifié, signé avec un autre secret, ou désignant un assignment qui n'est pas à ce testeur : page « lien invalide ou expiré », rien n'est révélé. Le jeton est revérifié à l'envoi du formulaire.
- **Une seule planification** : `planNextAssignment` passe du bot à `@microbeta/db` (`db` dépend maintenant de `core`, sans cycle) ; le fichier du bot devient un ré-export. Le site et le bot terminent un micro-test avec le même code.
- **Enregistrement** (`server/tester-page.ts`, `submitWebAnswers`), même schéma que `recordAnswer` du bot : transaction qui verrouille l'assignment (`FOR UPDATE`, donc Discord et la page web en même temps passent l'un après l'autre), vérifie testeur et statut, puis :
  - chaque question encore sans réponse est vérifiée par `core.parseAnswer` ; une erreur (obligatoire manquante, note hors limites…) : **rien n'est enregistré** et chaque erreur s'affiche sous sa question ;
  - une question modifiée depuis l'ouverture de la page (version différente) : rien n'est enregistré, la page se recharge avec la question à jour ;
  - réponses créées avec `questionSnapshot` et `channel = WEB` (`skipDuplicates` : une réponse arrivée entre-temps par Discord n'est pas remplacée) ; puis `IN_PROGRESS` (s'il reste des questions) ou `COMPLETED` + micro-test suivant à `completedAt + cadenceHours`.
- **Reprise** : les questions déjà répondues dans Discord sont **affichées avec leur réponse, en lecture seule**, et sautées dans le formulaire.
- **États** : pas encore envoyé, déjà terminé (merci + date du suivant), testeur désinscrit : message adapté, pas de formulaire. Un testeur en pause peut finir le micro-test en cours (comme dans le chat).
- **Formulaire** natif (radios, cases, zone de texte), mobile d'abord (grandes zones de clic, une colonne), vouvoiement comme le reste du site. Les pièces jointes (captures) restent une question ouverte de la SPEC : hors scope.

## Étapes

1. `planNextAssignment` dans `@microbeta/db`, ré-export côté bot.
2. `core` : `readWebAnswer` (formulaire → `AnswerInput`) + tests.
3. `server/tester-page.ts` + tests d'intégration (jeton, reprise, erreurs, version changée, fin et micro-test suivant, double envoi).
4. Page `/t/[token]`, formulaire, i18n ; `TESTER_LINK_SECRET` côté site.
5. E2E : micro-test complet, jeton expiré ou modifié, reprise.
6. `architecture.md`, `decisions.md`, `dev-setup.md`.
