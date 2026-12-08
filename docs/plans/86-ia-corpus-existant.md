# Plan — #86 W25 · IA sur un corpus existant : régénérer, ou générer un micro-test

## Objectif

Retour de test : une fois le corpus fait, l'IA n'était plus disponible (génération et import seulement sur un corpus vide).

## Décisions

- **Régénérer le corpus** (onglet Corpus, corpus non vide) : la fenêtre de génération (#75) en mode « remplacer ». L'appel IA se fait d'abord ; seulement s'il réussit, dans une transaction (campagne verrouillée) : chaque micro-test actif est supprimé s'il n'a jamais été attribué, archivé sinon (`core.removalMode`, comme une suppression à la main : les réponses reçues restent), puis le nouveau corpus est créé à la suite. Confirmation obligatoire (case à cocher) qui annonce combien seront remplacés.
- **Générer un micro-test** (page de création, #82) : le porteur décrit ce que le micro-test doit couvrir, avec les réglages de #75 sauf le nombre. `ai.generateMicroTest` produit exactement un micro-test, en lui donnant la liste des micro-tests existants pour qu'il ne les répète pas. Le résultat remplit le brouillon (titre, consignes, durée, questions) ; rien n'est enregistré avant « Créer le micro-test ».
- Les deux comptent comme une opération IA (`GENERATE`, quota) ; chaque appel est dans `AiUsage`. Pas de changement de schéma.
- Le fournisseur simulé respecte « 1 micro-test » et cite la demande, pour les tests sans réseau.

## Étapes

1. `ai` : `generateMicroTest`, accord « 1 micro-test » dans le message système + tests.
2. `web/server/generation.ts` : mode « remplacer » de la génération, `generateMicroTestDraft` + tests d'intégration.
3. Actions, fenêtre « Régénérer avec l'IA », panneau IA de la page de création, i18n.
4. E2E, `decisions.md`.
