# Plan — #34 C3 · Scénario de démo de bout en bout

## Objectif

Une démo devant le jury en moins de 10 minutes, sans accroc, deux fois de suite. La démo tourne en local (pas de déploiement, voir #33).

## Décisions

- **Un seul seed, devenu le seed « démo jury »** (`pnpm db:seed`) : la campagne « Appli de covoiturage étudiant » déjà bien avancée, pour montrer tableau de bord, réponses, boîte de réception et export sans attendre de vrais testeurs.
  - Plus de testeurs (8) et de réponses, aux textes variés : les graphiques et la matrice de progression ont de quoi montrer.
  - Des documents : un lien (maquette) et un petit PDF (guide de démarrage).
  - `DEMO_OWNER_DISCORD_ID` (facultative) : la campagne appartient à ce compte Discord, pour se connecter avec son vrai compte pendant la démo. Sinon, porteur « Léa », accessible par la connexion de dev.
  - À la fin, le seed affiche le lien d'invitation et un lien de page testeur (signé avec `TESTER_LINK_SECRET`) : plan B si Discord flanche.
- **Partie en direct** : créer une campagne, générer le corpus avec l'IA guidée (ou importer `docs/demo/plan-de-test.csv`), relire, ajouter un document, lancer, inviter un testeur (vrai compte Discord), répondre dans Discord.
- **`docs/demo.md`** : préparation (la veille, 15 min avant), déroulé minute par minute, plans B (IA : `AI_PROVIDER=fake` ; Discord : page web testeur ; réseau : tout est local).
- **Relances** : B5 (#26, piste bot) n'est pas fini ; la démo montre une testeuse relancée dans le seed et explique la règle, sans relance en direct.
- **Test Playwright du parcours porteur** (`e2e/demo.spec.ts`) : la partie site du déroulé, d'un bout à l'autre, avec l'IA simulée. C'est la répétition automatique de la démo.

## Étapes

1. Seed enrichi + test d'intégration du seed.
2. Fichier d'import de démo, `docs/demo.md`.
3. `e2e/demo.spec.ts`.
4. `dev-setup.md` (variable `DEMO_OWNER_DISCORD_ID`), `.env.example`.
