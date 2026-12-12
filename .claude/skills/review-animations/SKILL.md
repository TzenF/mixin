---
name: review-animations
description: Examine les animations et transitions du front (utilité, durée, courbe, fluidité, mouvement réduit) et propose quoi retirer ou régler.
argument-hint: "Page ou composant (sinon : le diff en cours, ou tout le front)"
disable-model-invocation: true
---

<!-- Adapté de emilkowalski/skills (review-animations + animation-performance, licence MIT, voir ../LICENSE-emilkowalski-skills) : traduit, fusionné, sans React ni Motion, ajusté aux tokens du projet. -->

# Examiner les animations

Examen seul : ne rien modifier avant l'accord de l'autrice. Le meilleur réglage est souvent la suppression.

## 1. Relever

Chercher `transition`, `animation`, `@keyframes`, `requestAnimationFrame`, `scrollIntoView` et `.animate(` dans
`web/src`. Les durées et courbes sont dans `web/src/styles/_tokens.scss`.

Un tableau : élément, déclencheur (clic, clavier, survol, arrivée, lecture), propriétés animées, durée, fréquence.
Fini quand chaque résultat de la recherche a sa ligne.

## 2. Juger chaque ligne

1. **À quoi ça sert ?** Montrer un état, une cause, un déplacement, ou éviter un saut. « C'est joli » ne suffit que
   pour ce qui est rare.
2. **À quelle fréquence ?** Action au clavier ou répétée sans cesse : pas d'animation. Dizaines de fois par jour :
   très discrète. Rare : on peut se faire plaisir.
3. **Durée.** Appui 100–160 ms, infobulle 125–200 ms, menu 150–250 ms, panneau 200–500 ms. Au-delà de 300 ms, il faut
   une raison (le disque qui tourne en a une : il amène le morceau sous le bras).
4. **Courbe.** Entrée et sortie : `ease-out`. Déplacement à l'écran : `ease-in-out`. Couleur : `ease`. Mouvement
   continu : `linear`. Jamais `ease-in` : il retarde l'instant qu'on regarde.
5. **Interruption.** Cliquer deux fois vite, ou faire demi-tour à mi-course : une `transition` repart d'où elle est,
   un `@keyframes` recommence à zéro. Rien ne doit bloquer un clic en attendant la fin.
6. **Fluidité.** `transform`, `rotate`, `scale`, `translate` et `opacity` sont bon marché. `width`, `height`, `top`,
   `margin` recalculent la page ; `box-shadow`, `background` et `filter` redessinent à chaque image. Jamais
   `transition: all`. Une variable CSS animée sur un parent recalcule tous ses enfants.
7. **Ce qui tourne sans fin.** Seulement pendant la lecture, et arrêté quand le son s'arrête. Un grand disque qui
   tourne est cher sur un téléphone : le mesurer.
8. **Point de départ.** Un menu ou une infobulle part de son bouton ; rien n'apparaît depuis `scale(0)`.
9. **Mouvement réduit.** La règle est écrite **une seule fois** dans `styles.scss` : pas de règle par composant. Elle ne
   couvre que le CSS : vérifier à part ce que fait le TypeScript (défilement doux, `.animate(`).
10. **Survol sur écran tactile.** Un mouvement au survol reste collé après un appui : voir la skill `mobile-native`.

Avant d'accuser la fluidité, nommer la cause. `will-change` vient en dernier, et seulement si on a vu le défaut. Dire
ce qui vient de la lecture du code et ce qui a été mesuré : cette machine est plus rapide qu'un téléphone.

## 3. Rendre

| Avant | Après | Pourquoi | Où |
|---|---|---|---|
| `transition: all 300ms` | `transition: rotate t.$duration-fast ease-out` | `all` anime aussi ce qu'on n'a pas prévu | `fichier:ligne` |

Le plus gênant d'abord, dans cet ordre de remède : supprimer, réduire, changer la courbe, rendre interruptible, passer à
une propriété bon marché. Une nouvelle valeur devient un token, jamais un chiffre dans le composant.

Finir par un verdict net (« à corriger avant de commiter » ou « rien de bloquant »), puis par ce qui est bon et à ne
pas toucher.
