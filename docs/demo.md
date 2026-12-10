# Démo jury : déroulé et préparation

> #34 (C3). Objectif : moins de 10 minutes, sans accroc, deux fois de suite. Tout tourne **en local** (pas de déploiement, voir #33).

Deux personnes : le **présentateur**, côté porteur sur l'ordinateur relié au projecteur, et le **testeur**, avec Discord sur son téléphone. On peut projeter l'écran du téléphone ou le montrer à la caméra.

Deux campagnes servent pendant la démo :

- **en direct** : « Flashy, révisions », créée devant le jury pour montrer la création, l'IA et l'arrivée d'un testeur ;
- **déjà avancée** : « Appli de covoiturage étudiant », installée par `pnpm db:seed`. Elle a 8 testeurs, 37 réponses, des documents et des questions en attente, pour montrer les résultats sans attendre plusieurs jours.

## La veille

1. `git pull`, `pnpm install`, `docker compose up -d --wait`, `pnpm db:deploy`.
2. `.env` :
   - `DEMO_OWNER_DISCORD_ID` : l'id Discord du présentateur. La campagne de démo lui appartient, il se connecte avec son vrai compte.
   - `AI_PROVIDER` vide (Groq) et `GROQ_API_KEY` remplie. Vérifier le quota Groq du jour.
   - `TESTER_LINK_SECRET`, `AUTH_SECRET`, `AUTH_DISCORD_ID` et `AUTH_DISCORD_SECRET`, `DISCORD_BOT_TOKEN` et `DISCORD_HUB_GUILD_ID` remplis.
   - `ADMIN_DISCORD_IDS` contient l'id du présentateur (pour la page admin).
3. Le compte Discord du testeur **n'est pas** encore dans le serveur commun (sinon on ne voit pas l'arrivée). Il a ses **messages privés ouverts** pour les membres du serveur.
4. Répétition complète, deux fois de suite, avec `pnpm db:seed` entre les deux.
5. Répétition automatique de la partie site : `pnpm test:e2e demo` (le `pnpm dev` doit être arrêté).

## 15 minutes avant

1. `pnpm db:seed`, puis garder les deux liens qu'il affiche : invitation et **page testeur de Gaëlle** (plan B).
2. `pnpm dev` (site et bot). Vérifier que le bot est « en ligne » dans Discord.
3. Navigateur en plein écran, zoom à 125 %, thème sombre. Ouvrir les onglets :
   - accueil `http://localhost:3000` (déconnecté) ;
   - campagne de démo : tableau de bord, réponses, boîte de réception ;
   - `/admin`.
4. Copier dans le presse-papiers la description du produit Flashy (ci-dessous).
5. Téléphone du testeur : Discord ouvert, notifications sonores coupées.

Description à coller : _« Flashy est une appli mobile de fiches de révision pour les étudiants. On crée ses fiches en quelques secondes, et l'appli les fait réviser au bon moment grâce à la répétition espacée. »_

## Déroulé (9 min 30)

| Temps | Écran                       | Ce qu'on montre                                                                                                                                                                                                                                                                                                                                                                        | Ce qu'on dit                                                                                                        |
| ----- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 0:00  | Accueil                     | La page publique, puis « Se connecter avec Discord ».                                                                                                                                                                                                                                                                                                                                  | Le problème : un long questionnaire, personne ne le finit. Pipette envoie des micro-tests de 5 minutes sur Discord. |
| 0:45  | Nouvelle campagne           | Nom « Flashy, révisions », description collée, lien `https://flashy.example`, date limite dans 15 jours.                                                                                                                                                                                                                                                                               | Le porteur décrit son produit, rien de plus.                                                                        |
| 1:30  | Corpus → Générer            | Réglages : 3 micro-tests, 5 min, tutoiement, consigne « insister sur la création de la première fiche ». Générer.                                                                                                                                                                                                                                                                      | L'IA propose un plan de test découpé ; la sortie est validée, le coût enregistré.                                   |
| 2:30  | Relecture                   | Ouvrir un micro-test, modifier une question, en insérer une de la banque (NPS). Montrer « Régénérer » et « Générer un micro-test avec l'IA » sans les lancer.                                                                                                                                                                                                                          | Le porteur garde la main : tout reste modifiable, même pendant la campagne, sans fausser les réponses déjà reçues.  |
| 3:30  | Documents                   | Sur le premier micro-test : « Ajouter un lien » (maquette).                                                                                                                                                                                                                                                                                                                            | Le testeur reçoit aussi les documents utiles.                                                                       |
| 4:00  | Lancer → Réglages           | « Lancer la campagne », puis copier le lien d'invitation et l'envoyer au testeur.                                                                                                                                                                                                                                                                                                      | Rythme et relances réglables.                                                                                       |
| 4:30  | Téléphone                   | Le testeur ouvre le lien, se connecte avec Discord, accepte. Le bot lui écrit : message d'accueil, « J'accepte de participer », puis le premier micro-test arrive (moins d'une minute), avec la maquette ajoutée à 3:30 en bouton lien. Il répond à deux questions avec les boutons, montre ℹ️ « Qui es-tu ? », puis pose une question avec ❓ (« Faut-il un compte pour réviser ? »). | Aucun message sans accord ; `/stop` désinscrit tout de suite (RGPD).                                                |
| 6:30  | Campagne de démo            | Tableau de bord : progression par testeur, Chloé en retard et relancée 2 fois, David injoignable, Emma désinscrite, taux de complétion. En option, sur la campagne en direct : 🔔 « Relancer maintenant » sur le testeur du téléphone, la relance arrive avec la question en cours.                                                                                                    | Les relances partent toutes seules (J+1, J+3), puis le testeur passe inactif.                                       |
| 7:30  | Réponses                    | Notes et graphiques par question, réponses en texte. « Exporter en CSV », ouvrir dans Excel.                                                                                                                                                                                                                                                                                           | Les réponses de Discord et du web arrivent au même endroit.                                                         |
| 8:15  | Boîte de réception          | La question posée par le testeur à 4:30 : y répondre, la réponse arrive sur son téléphone. La question de Bob (« Faut-il un vrai permis ? ») reste en attente : **ne pas y répondre**, son compte Discord est fictif et l'envoi échouerait.                                                                                                                                            | Le bot répond seul aux questions de base et transmet les autres.                                                    |
| 8:45  | Admin                       | Coût IA total et par porteur, envois en échec.                                                                                                                                                                                                                                                                                                                                         | Une génération coûte moins d'un centime ; les quotas Gratuit / Pro protègent le budget.                             |
| 9:15  | Retour sur la campagne live | La réponse du testeur est déjà dans « Flashy ».                                                                                                                                                                                                                                                                                                                                        | Conclusion.                                                                                                         |

## Plans B

| Problème                                        | Que faire                                                                                                                                                                                                         |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L'IA est lente ou en erreur (quota Groq)        | Arrêter `pnpm dev`, mettre `AI_PROVIDER="fake"` dans `.env`, relancer. Ou « Importer un plan existant » avec `docs/demo/plan-de-test.csv` (même IA), ou ajouter un micro-test à la main avec un modèle de départ. |
| Discord ne répond pas, ou le bot est hors ligne | Ouvrir le **lien de page testeur de Gaëlle** affiché par le seed : même micro-test, réponses enregistrées au même endroit, documents visibles.                                                                    |
| La connexion Discord du porteur échoue          | Connexion de dev sur la page de connexion (`pnpm dev` seulement), porteur « Léa (porteuse démo) » si `DEMO_OWNER_DISCORD_ID` est vide.                                                                            |
| Le testeur est déjà dans le serveur commun      | Le lien d'invitation marche quand même : il accepte, le bot lui écrit.                                                                                                                                            |
| Tout a déraillé                                 | `pnpm db:seed` remet la campagne de démo en état ; la campagne en direct disparaît aussi.                                                                                                                         |

## Ce qui n'est pas encore dans la démo

Rien : depuis les relances (B5, #26), tout le parcours est en place. Les relances automatiques se voient dans le seed (Chloé : « Relancé 2 fois », inactive), et « Relancer maintenant » peut se montrer en direct sur le testeur du téléphone (voir 6:30).

Le recrutement sur le serveur du porteur (#29) n'est pas dans le déroulé. Si le jury le demande : `/annonce-campagne` dans un salon du serveur commun, puis « Participer » depuis le téléphone. Il faut que la campagne appartienne au compte Discord du présentateur (`DEMO_OWNER_DISCORD_ID` renseignée avant `pnpm db:seed`) ; la campagne de « Léa » ne s'annonce pas.
