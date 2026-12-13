---
name: mobile-native
description: Corrige ce qui trahit un site web sur un téléphone (survol collé, zoom dans un champ, hauteur fausse, encoche, geste qui se bat avec le défilement). À utiliser quand on travaille l'affichage téléphone ou tactile de Mixin, ou quand quelque chose « marche sur ordinateur mais pas sur mon téléphone ».
---

<!-- Adapté de emilkowalski/skills (mobile-native, et la partie tactile de gestures, licence MIT, voir ../LICENSE-emilkowalski-skills) : traduit, sans React, essai sur appareil compatible avec nos ports fermés. -->

# À l'aise sur téléphone

Presque tout se règle en une ligne de CSS ou une balise, une seule fois, dans `web/src/styles.scss`,
`web/src/styles/_mixins.scss` ou `web/src/index.html`. Pas de détection d'appareil en TypeScript : les requêtes média
disent ce que l'écran sait faire.

## Symptômes

| Ce qu'on constate | Correction | À savoir |
|---|---|---|
| Survol qui reste allumé après un appui | `@media (hover: hover) and (pointer: fine)` autour du `:hover` | dans le mixin, pas dans chaque composant ; ne pas y enfermer `:focus-visible` |
| Éclair gris au toucher | `-webkit-tap-highlight-color: transparent` sur `html` | seulement si chaque bouton a un état `:active` |
| Appui qui semble mou | état `:active` immédiat, `touch-action: manipulation` sur boutons et liens | |
| La page zoome quand on écrit | 16 px minimum dans `input`, `select`, `textarea` | **jamais** `user-scalable=no` ni `maximum-scale=1` : le zoom est un droit |
| Bas d'une feuille caché par la barre du navigateur | `dvh` pour ce qui suit l'écran (feuille d'ajout), `svh` pour un haut de page | `vh` = la hauteur **sans** la barre |
| La page défile derrière la feuille | `overscroll-behavior: contain` sur la feuille | pas de `preventDefault()` sur `touchmove` |
| Contenu sous l'encoche ou la barre d'accueil | `viewport-fit=cover`, puis `env(safe-area-inset-*)` sur le menu fixe et la feuille | sans la balise, `env()` vaut 0 |
| Barre du navigateur d'une autre couleur | `<meta name="theme-color">` = couleur du haut de page | Mixin n'a qu'un thème, sombre : une seule balise |
| Appui long qui sélectionne un bouton | `user-select: none` sur boutons et poignées | jamais sur `body` : titres et artistes doivent se copier |
| Glisser qui fait défiler la page | `touch-action` sur la zone : `pan-y` si le geste est horizontal, `none` sur une poignée seulement | `none` sur une ligne entière empêche de défiler la liste |
| Mauvais clavier | `inputmode="decimal"` (BPM), `"numeric"` (minutes), `"url"` (lien Deezer), `enterkeyhint` | accepter la virgule **et** le point |
| Action visible seulement au survol | la montrer toujours sur écran tactile | `@media (hover: none)` |
| Cible trop petite | 44 px (`$control-height`) ; agrandir la zone, pas le dessin, avec un `::before` | les boutons `.small` font 32 px : vérifier l'écart entre eux |

Appliquer une ligne là où son symptôme existe, pas toute la table par habitude.

## Gestes (courbe du BPM, liste du set)

- Doigt posé : l'élément **suit exactement** le doigt, sans transition. Doigt levé : il rejoint sa place en
  `transition`, jamais en `@keyframes`.
- Capturer le pointeur au début du geste ; ignorer un deuxième doigt ; gérer `pointercancel` comme un abandon.
- Tout geste garde son équivalent au clavier (déjà le cas de la courbe).

## Essayer

1. Navigateur à 375 px, puis 320 : mise en page, débordement (`scrollWidth` égal à `innerWidth`), taille des cibles.
2. **L'émulation ne montre pas** le survol collé, le zoom d'un champ, l'encoche, le clavier ni la barre du navigateur.
   - iPhone : simulateur iOS du Mac, sur `http://localhost:4200` (il partage le réseau du Mac).
   - Android : `adb reverse tcp:4200 tcp:4200`, téléphone branché en USB, même adresse.
   - **Ne jamais publier le port du front sur le réseau local** : son proxy ouvrirait toute l'API (`docs/pieges.md`).
3. Le toucher, la fluidité et le son sur iOS demandent un vrai téléphone.

## Rendre

En quelques lignes : le symptôme et sa cause, ce qui a changé et où, puis **ce que seule l'autrice peut vérifier sur
son téléphone**.
