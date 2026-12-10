# #100 — B12 · Rappeler la campagne et l'étape dans chaque micro-test

## Constat

Essai manuel du 2026-12-10 : le message d'un micro-test ne donne que son titre et sa durée. Un testeur qui le reçoit deux jours après le précédent, ou qui participe à plusieurs campagnes, ne sait plus d'où il vient ni où il en est.

## Ce qui change pour le testeur

Intro d'un micro-test (avec ou sans documents) :

```
📝 **Nouveau micro-test : Première impression du site**
**Test campagne** · micro-test 2 sur 4
Environ 5 minutes · 5 questions
```

Relances :

```
⏰ Petit rappel : le micro-test « Première impression du site » (2 sur 4) de **Test campagne** attend encore tes réponses. On reprend où tu en étais :
```

Message de fin :

```
🎉 Micro-test terminé, merci !
📊 **Test campagne** : 2 micro-tests terminés sur 4.
Le prochain arrive dans environ 2 jours.
```

## Règle (packages/core)

- `core.microTestStep(microTests, microTestId)` (`journey.ts`) : rang (à partir de 1) du micro-test parmi les micro-tests **actifs** de la campagne, rangés comme partout (`activeInOrder`), et leur nombre. `null` si le micro-test est archivé (envoyé puis archivé) : le message garde alors le nom de la campagne, sans rang.
- Le total est celui de `core.testerJourney` (micro-tests actifs) : 📊 « Où j'en suis ? » et ces messages disent la même chose.
- Message de fin : `completed` et `total` de `core.testerJourney`, calculés après la fin du micro-test, comme 📊.

## Code (apps/bot)

- `send-microtest.ts` : lit le nom de la campagne et ses micro-tests (`id`, `position`, `archivedAt`), passe `campaignName` et `step` à `buildMicroTestMessage` / `buildMicroTestIntroMessage`.
- `send-reminder.ts` : idem, `step` passé à `buildReminderMessage`.
- `answer.ts` (`recordAnswer`) : quand le micro-test se termine, relit les micro-tests de la campagne et les assignments du testeur (dans la transaction), et renvoie `progress: { campaignName, completed, total }` avec `kind: "completed"`.
- `handlers.ts` : `completionContent` reçoit `progress`.
- Textes dans `packages/i18n` (`bot.microtest.campaignStep`, `bot.microtest.campaignOnly`, `bot.reminder.label*`, `bot.answer.progress*`).

Pas de changement de schéma, pas de nouvelle tâche.

## Tests

- core : `microTestStep` (ordre, archivés ignorés, archivé → `null`, inconnu → `null`).
- bot unitaires : intro avec et sans rang, relance avec et sans rang, message de fin avec progression (singulier et pluriel).
- bot intégration : `send-microtest` (le micro-test 2 sur 2 annonce « 2 sur 2 »), `recordAnswer` renvoie la progression.
