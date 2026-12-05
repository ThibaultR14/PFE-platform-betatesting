# Plan — #16 W12 · Boîte de réception des questions testeurs

## Objectif

`/app/inbox` : les questions posées par les testeurs (`/question` dans Discord, #28) arrivent ici. Le porteur les filtre par campagne et par état, et répond ; le bot renvoie la réponse au testeur (tâche `reply`). Un compteur des questions en attente est visible dans l'en-tête.

## Décisions

- **Réponse** (`core.parseReplyInput`) : 1 à 1 500 caractères (le bot l'envoie dans un message Discord, limité à 2 000, avec son contexte).
- **Répondre** (`server/inbox.ts`, `replyToQuestion`) : mise à jour **conditionnelle** (`status = OPEN` et campagne du porteur) qui renseigne `reply`, `repliedAt` et passe en `ANSWERED`. Seule la requête qui a fait passer la question en `ANSWERED` envoie la tâche `reply` : un double envoi du formulaire ne crée qu'une tâche (et la clé anti-doublon `reply:<id>` est une seconde barrière). Si l'envoi de la tâche échoue, la question repasse en `OPEN` pour que le porteur puisse réessayer.
- **Isolation** : toutes les lectures et écritures filtrent sur `tester.campaign.ownerId`. Un filtre `?campagne=` d'une campagne d'un autre porteur ne renvoie rien.
- **Ordre** : en attente d'abord (les plus anciennes en premier : ce sont celles qui attendent le plus), puis répondues (les plus récentes d'abord). Filtres dans l'URL (`?campagne=…&etat=…`), donc partageables et sans JavaScript.
- Le statut du testeur est affiché (un testeur désinscrit ne recevra pas la réponse : c'est le bot qui vérifie, #28).
- **Compteur dans l'en-tête** : lien « Boîte de réception » avec le nombre de questions en attente (badge), relu à chaque rendu.

## Étapes

1. `core/reply.ts` + tests.
2. `server/inbox.ts` + tests d'intégration (une seule tâche, double envoi, isolation, filtres, échec de la tâche).
3. Page `/app/inbox`, formulaire de réponse, filtres, compteur dans l'en-tête, i18n.
4. E2E.
5. `architecture.md`, `decisions.md`.
