# Plan — #75 W21 · Génération IA guidée par le porteur

## Objectif

Retour de test : le porteur doit pouvoir beaucoup plus guider l'IA que par la seule description du produit.

## Décisions

- **Réglages** (`core/generation-guidance.ts`, validés côté serveur) :
  - consignes libres (2 000 caractères au plus) : priorités, parcours à tester, public, ce qu'il faut éviter… ;
  - nombre de micro-tests : automatique (2 à 6) ou un nombre précis de 2 à 6 ;
  - durée visée par micro-test : 3 à 15 minutes, 5 par défaut ;
  - types de question autorisés : au moins un, tous par défaut ;
  - ton : tutoiement (par défaut, comme le bot, `docs/design.md`) ou vouvoiement.
- **Prompt** : les règles du message système suivent les réglages (nombre, durée, types, ton). Les consignes vont dans le message utilisateur, dans une balise `<consignes>`, et le système précise qu'elles orientent le contenu mais ne changent ni les règles ni le format (comme la description, ce sont des données du porteur).
- **Validation** : `validateCorpus` vérifie aussi le nombre demandé et les types autorisés ; un écart est renvoyé au modèle pour la seconde tentative, comme les autres erreurs.
- **Fournisseur simulé** : il lit les réglages dans le prompt (nombre, types, consignes) et produit un corpus qui les respecte, pour tester sans réseau que les réglages arrivent bien jusqu'à l'IA.
- Les réglages ne sont pas enregistrés (pas de changement de schéma) : la fenêtre repart des valeurs par défaut. Quotas et `AiUsage` inchangés.

## Étapes

1. `core` : `parseGenerationGuidance`, `DEFAULT_GUIDANCE`, `GUIDANCE_LIMITS` + tests.
2. `ai` : `corpusSystemPrompt(guidance)`, `corpusPrompt`, `validateCorpus(corpus, guidance)`, fournisseur simulé + tests.
3. `web` : `generateCampaignCorpus(…, guidance)`, action qui valide les réglages, fenêtre « Générer avec l'IA » avec les champs.
4. i18n, E2E `generation.spec.ts`, `decisions.md`.
