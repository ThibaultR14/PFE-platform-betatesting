# Plan — #11 W7 · Rythme, relances et lancement de la campagne

## Objectif

Le porteur règle le rythme de sa campagne (délai entre deux micro-tests, relance 1, relance 2), la lance quand le corpus est prêt, la met en pause, la reprend ou la termine.

## Décisions

- **Pas de migration** : `cadenceHours`, `reminder1Hours`, `reminder2Hours` (48 / 24 / 72 h par défaut) et `status` existent déjà.
- **Cycle de vie dans `core`** (`core/campaign-status.ts`) : quatre actions, `launch` (DRAFT → ACTIVE), `pause` (ACTIVE → PAUSED), `resume` (PAUSED → ACTIVE), `finish` (ACTIVE ou PAUSED → DONE). DONE est définitif. Toute autre transition est refusée (`nextCampaignStatus` renvoie `null`).
- **Vérifications avant de lancer** (`core.launchErrors`) : au moins un micro-test actif ; chaque micro-test actif a au moins une question ; aucune question à l'énoncé vide ; date limite pas encore passée. Chaque erreur a un code (et le titre du micro-test en cause) que le site traduit en message clair.
- **Rythme** (`core.parseRhythmInput`) : heures entières ; délai entre deux micro-tests de 1 à 720 h (30 jours) ; relances de 1 à 720 h, la relance 2 après la relance 1. Modifiable tant que la campagne n'est pas terminée ; une modification vaut pour les prochains envois (les assignments déjà planifiés gardent leur date). L'envoi des relances lui-même est côté bot (#26).
- **Côté site** : `server/campaign-status.ts` (`changeCampaignStatus`) verrouille la campagne (`FOR UPDATE`), revérifie la transition et, pour `launch`, le corpus, dans la même transaction. Nouvel onglet **Réglages** (rythme et relances). Les boutons Lancer / Pause / Reprendre / Terminer sont dans l'en-tête de la campagne ; Lancer et Terminer demandent une confirmation.
- **Pause** : le bot n'envoie rien tant que la campagne n'est pas ACTIVE (`core.isDue`, déjà en place) ; à la reprise, les micro-tests arrivés à échéance partent au prochain passage du planificateur.
- **Versions de question** : déjà en place depuis #8 (`core.nextQuestionVersion`). Ajout d'un test d'intégration : modifier une question déjà répondue incrémente `version` et ne touche pas aux `Answer` (ni à leur `questionSnapshot`).

## Étapes

1. `core/campaign-status.ts`, `core/rhythm.ts` + tests (transitions autorisées et interdites, vérifications de lancement, saisie du rythme).
2. `server/campaign-status.ts`, `server/campaigns.ts` (`updateRhythm`) + tests d'intégration ; test de version avec réponses.
3. Onglet Réglages, boutons de statut dans l'en-tête, i18n.
4. E2E : lancer une campagne invalide (message), la lancer, pause, reprise, terminer ; régler le rythme.
5. `decisions.md`, `architecture.md`.
