# Plan — #84 B11 · Envoyer les documents d'un micro-test dans Discord

## Objectif

Les documents d'un micro-test (#83 : liens et fichiers joints par le porteur) arrivent dans Discord avec le micro-test, et plus seulement sur la page web testeur.

## Décisions

- **Sans document, rien ne change** : un seul message, l'intro et la première question.
- **Avec des documents, deux messages** :
  1. l'intro (titre, durée, consignes) et une section « 📎 Documents » : les fichiers en pièces jointes Discord, les liens en boutons lien ;
  2. la première question, construite par `buildQuestionMessage` comme les suivantes.

  Pourquoi pas tout dans le message de la question : quand le testeur répond, le message perd ses boutons (`components: []`), donc les boutons des liens disparaîtraient dès la première réponse. Un message à part n'est jamais modifié : les documents restent sous la main pour toutes les questions.

- **Pas de doublon si la tâche est rejouée** (critère de l'issue), sans changer le schéma : l'assignment passe en `SENT` **juste après** le message des documents, avant la question. Si la tâche est rejouée, elle s'arrête à `alreadySent`.
  - Si la question échoue alors (erreur passagère) : l'échec est journalisé (`OutboundMessage` FAILED) et la tâche n'est pas relancée, puisqu'elle s'arrêterait à `alreadySent`. La question en cours sera reposée par les relances (#26), comme pour une question suivante qui échoue (voir `sendNext`).
  - Messages privés fermés au 2e message : même règle qu'aujourd'hui, le testeur `ACTIVE` passe `UNREACHABLE`.
  - Il reste la fenêtre déjà acceptée partout : Discord a reçu le message, mais la transaction qui suit échoue.
- **Ce qui part en pièce jointe** : les fichiers, dans l'ordre, tant que le total reste sous **8 Mio** et qu'on a moins de 10 pièces jointes (maximum Discord par message). Les fichiers font au plus 4 Mo (`RESOURCE_LIMITS`). Discord accepte 20 Mio par fichier, mais sa limite par requête n'est pas documentée : on reste prudent, car un envoi refusé serait retenté en boucle.
- **Ce qui part en bouton lien** :
  - un lien du porteur, si son adresse fait au plus 512 caractères (limite d'un bouton Discord) ;
  - un fichier qui ne tient pas dans le budget : bouton vers sa route signée `/t/<token>/documents/<id>` (#83), qui sert le fichier dès que l'assignment n'est plus `SCHEDULED` ;
  - un lien trop long : bouton vers la page testeur `/t/<token>`, qui liste tous les documents.
  - Libellé coupé à 80 caractères, au plus 5 boutons par rangée (10 documents max → 2 rangées).
- **Lien web pas configuré** (`WEB_URL` ou `TESTER_LINK_SECRET` absents, en dev) : un document qui ne peut partir ni en pièce jointe ni en bouton est cité par son libellé, « à voir sur la page web ».
- **Lecture en base** (consigne de #88) : les documents sont lus sans leur contenu. Le contenu est lu au moment de l'envoi, fichier par fichier, avec `microTestFile.findUnique({ where: { resourceId } })`. Un fichier supprimé entre-temps est ignoré.
- **Journal** : une seule ligne `OutboundMessage` MICROTEST SENT par micro-test (le message des documents), comme aujourd'hui. Le journal détaillé viendra avec B10 (#31).
- Le choix pièce jointe / bouton dépend des limites de Discord, pas d'une règle métier : il reste dans `apps/bot` (`microtest/documents.ts`), comme les autres limites de `message.ts`.

## Étapes

1. `messaging.ts` : `DmMessage.files?` (nom et octets). `discord/dm.ts` les passe à discord.js (`files: [{ attachment, name }]`).
2. `microtest/documents.ts` : `planDocuments(resources, links)` → pièces jointes, boutons, documents cités. Tests unitaires : budget, 10 pièces jointes max, URL trop longue, fichier trop gros, sans lien web, ordre, libellés coupés.
3. `microtest/message.ts` : `buildMicroTestIntroMessage` (intro + documents, sans question). Tests unitaires.
4. `send-microtest.ts` : lecture des documents, chargement des fichiers, envoi en deux temps. Tests d'intégration : un lien et un PDF arrivent (pièce jointe + bouton) ; rejouer n'envoie rien ; question en échec → assignment `SENT`, échec journalisé ; DM fermés au 2e message → `UNREACHABLE`.
5. i18n (`bot.microtest.documents.*`), `docs/demo.md` (B11 n'est plus « pas encore dans la démo »), `architecture.md` si besoin.
6. Vérification à la main : `pnpm db:seed`, un micro-test avec le PDF du seed envoyé à un vrai compte.
