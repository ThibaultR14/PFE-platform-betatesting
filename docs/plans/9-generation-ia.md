# Plan — #9 W5 · Génération du corpus par l'IA

## Objectif

Sur une campagne au corpus vide, « Générer avec l'IA » crée un brouillon de corpus (micro-tests et questions) à partir de la description du produit. Le porteur le relit et le modifie dans l'éditeur (W3, W4). Chaque appel IA est enregistré dans `AiUsage`.

## Décisions

- **`packages/ai`** (nouveau) : seul paquet qui parle à un fournisseur d'IA.
  - interface `AiProvider` (`generate(request) → { output, usage }`) : le reste du code ne connaît pas Anthropic, et les tests passent un fournisseur simulé ;
  - `AnthropicProvider` : SDK `@anthropic-ai/sdk`, `client.messages.parse()` + `zodOutputFormat` (sorties structurées : JSON conforme au schéma) ;
  - `FakeProvider` : corpus fixe, pour les tests E2E (`AI_PROVIDER=fake`), jamais utilisé sans cette variable.
- **Modèle** : `claude-haiku-5-5` par défaut (décision du 2026-11-24 : Haiku pour commencer, banc d'essai Haiku / Sonnet dans #32), réglable par `AI_GENERATE_MODEL`. Réflexion adaptative (active par défaut sur Haiku 5.5), effort `medium` explicite.
- **Validation en deux temps** : le schéma Zod de la sortie (structure), puis les règles de l'éditeur (`core.parseMicroTestInput`, `core.parseQuestionInput` : 2 à 25 choix, 500 caractères…). Une sortie refusée, tronquée (`max_tokens`) ou refusée par le modèle (`refusal`) donne **une seule nouvelle tentative**, avec la liste des erreurs dans la demande. Deux échecs → `AiGenerationError` avec un code (`invalidOutput`, `refused`, `unavailable`) que le site traduit.
- **Coût** : table de prix dans `packages/ai` (Haiku 5.5 : 0,10 $ / 0,50 $ par million de tokens, 0,50 $ / 2,50 $ au-delà de 100 000 tokens d'entrée ; Sonnet 5.5 : 2 $ / 10 $). **Chaque appel** (y compris une tentative ratée) est passé au callback `onUsage`, que le site écrit dans `AiUsage` (`kind = GENERATE`).
- **Forme générée** : des micro-tests (titre, consignes, durée, 3 à 5 questions) enregistrés comme brouillon dans le corpus. Le découpage fin par l'IA est #10.
- **Côté site** (`server/generation.ts`, `import "server-only"`) : campagne du porteur, corpus vide (sinon refus). Après l'appel IA, la transaction verrouille la campagne (`FOR UPDATE`) et revérifie que le corpus est vide : un double clic ne crée pas deux corpus. La clé `ANTHROPIC_API_KEY` reste côté serveur (pas de préfixe `NEXT_PUBLIC_`).
- **Quotas** (3 générations par mois en Gratuit) : hors scope, W15 (#19). `AiUsage` est déjà là pour les compter.
- Durée : une génération peut prendre jusqu'à une minute ; `maxDuration = 120` sur la page Corpus (server action), état de chargement explicite.

## Changement du 2026-12-05 : pas de clé Anthropic

L'école ne fournit pas de clé Anthropic. Ajout d'un `OpenAiCompatibleProvider` (SDK `openai`) pour **Groq** (défaut, `openai/gpt-oss-120b`, gratuit) et **Gemini** (`gemini-3.8-flash`, développement seulement), choisis par `AI_PROVIDER`. `AnthropicProvider` reste pour une clé payante. Détails : docs/decisions.md, 2026-12-05.

## Étapes

1. `packages/ai` : `provider.ts`, `anthropic.ts`, `fake.ts`, `pricing.ts`, `corpus.ts` (schéma, prompt, `generateCorpus`) + tests (fournisseur simulé : JSON valide, invalide puis nouvelle tentative, deux échecs, refus, coût, `onUsage`).
2. `apps/web/src/server/generation.ts` + tests d'intégration (enregistrement du brouillon, `AiUsage`, corpus non vide refusé, double génération, propriétaire).
3. Bouton et fenêtre « Générer avec l'IA » sur un corpus vide, état de chargement, erreurs lisibles (i18n).
4. E2E avec `AI_PROVIDER=fake`.
5. `.env.example`, `dev-setup.md`, `architecture.md`, `decisions.md`.
6. Fournisseurs gratuits : `openai-compatible.ts` + tests (fausse API), `generationConfig` choisi par `AI_PROVIDER`, doc.
