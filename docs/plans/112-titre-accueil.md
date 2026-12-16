# #112 — Un titre d'accueil qui reflète ce que propose Pipette

## But

« Faites tester votre produit, cinq minutes à la fois. » laisse croire que nous fournissons les
testeurs, et ne retient que la durée d'un micro-test. Nouveau titre : « Le bêta-test de votre
produit, géré de A à Z. »

## Changement

`app.tagline` dans `packages/i18n/src/fr.ts`. Le texte n'est écrit qu'à cet endroit : la page
d'accueil, la description du site, l'image de partage et le test E2E de l'accueil le lisent par
`t("app.tagline")`.

Sur l'image de partage (`opengraph-image.tsx`), `textWrap: "balance"` évite une coupure au milieu de
« de A à Z ».

Le paragraphe sous le titre ne change pas : il détaille le plan de test, les envois, les relances et
les réponses.

## Vérification

`pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, le test E2E de l'accueil, et un
coup d'œil à la page et à l'image de partage.
