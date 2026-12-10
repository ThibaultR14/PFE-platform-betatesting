# #96 — Email facultatif du testeur sur la page d'accord

## But

`Tester.email` n'est rempli nulle part en vrai : l'email de secours (#30) ne part jamais. La page
d'accord `/join/<code>` demande l'adresse, facultative, avant « J'accepte ».

Le schéma a déjà `Tester.email String?` : pas de migration.

## Règle (`packages/core/src/tester-email.ts`)

`parseTesterEmail(raw)` :

- vide ou espaces → `{ ok: true, value: null }` (pas d'email) ;
- espaces autour retirés ; plus de 254 caractères → `tooLong` ;
- forme `local@domaine.tld` sans espace ni second `@` → sinon `invalid` ;
- `{ ok: true, value }` : l'adresse telle que tapée, sans les espaces.

Réutilisée par le script `welcome:test --email=` du bot (qui ne vérifiait que la présence d'un `@`).

## Serveur

- `registerTester` (`@microbeta/db`) prend un `email` facultatif, enregistré à la création.
  Le bouton « Participer » (#29) n'en passe pas.
- `acceptInvitation` reçoit l'email brut du formulaire et le valide **avant tout** (ni ajout au
  serveur commun, ni testeur, ni tâche) : nouvelle issue `{ status: "invalidEmail", error }`.
- Testeur déjà inscrit : rien ne change (pas de mise à jour de l'email), comme aujourd'hui.

## Action et page

- L'action d'accord passe par `useActionState`. Elle lit la session **sans l'effacer**, appelle
  `acceptInvitation`, et :
  - `invalidEmail` : renvoie l'erreur et la valeur tapée ; la session reste, le testeur corrige et
    revalide sans repasser par Discord ;
  - autre issue : efface la session et redirige vers `?etat=<issue>` comme aujourd'hui.
- Formulaire d'accord en composant client (`consent-form.tsx`) : champ « Email (facultatif) »,
  aide (à quoi il sert, le porteur ne le voit pas), erreur sous le champ (`aria-invalid`,
  `aria-describedby`), `noValidate` (messages du serveur). « Je refuse » reste un formulaire à part.

## Textes (`packages/i18n`)

- `web.join.consent.data` : mentionne l'email facultatif.
- `web.join.consent.email.{label,hint,errors.invalid,errors.tooLong}`.
- `/confidentialite` : section « Qui les voit » (le porteur ne voit pas l'email, il sert seulement
  à prévenir le testeur quand le bot ne peut plus lui écrire), date de mise à jour.

## Tests

- Unitaires : `parseTesterEmail`.
- Intégration (`invitation.int.test.ts`) : avec email → enregistré ; invalide → rien (pas d'ajout
  au serveur, pas de testeur, pas de tâche) ; sans email → `null`.
- E2E (`join.spec.ts`) : adresse invalide → erreur, rien de créé ; correction → inscrit avec
  l'email, sans se reconnecter.

## Docs

`architecture.md` (flux 2 et « Collecte de l'email »), `decisions.md`.

Hors scope : le parcours « bot sur le serveur du porteur » (#29).
