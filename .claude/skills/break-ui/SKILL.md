---
name: break-ui
description: Met un composant ou une page à l'épreuve des pires données réalistes (noms très longs, valeurs absentes, 0, 1 ou 500 morceaux) et liste ce qui casse. À utiliser pour chercher les cas limites d'un écran, ou avant de dire finie une page qui affiche des données.
---

<!-- Adapté de emilkowalski/skills (licence MIT, voir ../LICENSE-emilkowalski-skills) : traduit, données de Mixin, sans sélecteur « démo / pire cas » dans l'application. -->

# Casser l'interface

Les données de démonstration flattent toujours le dessin. Ici on prend, pour chaque valeur affichée, le **pire cas
réaliste**, et on regarde ce qui casse. On ne redessine pas le composant.

## Règles

1. **Plausible, ou à la limite du schéma.** Un vrai titre à rallonge, ou la longueur que l'API accepte vraiment ;
   `aaaaaaaa…` ne prouve rien. Pas de limite trouvée : c'est un constat à signaler.
2. **Changer les données, pas le composant** : elles entrent par la réponse d'API, jamais par le HTML ou le CSS.
3. **La base de dev contient les vrais sets de l'autrice** : ne rien y créer ni modifier pour ce test sans son accord.
4. **Lister avant de corriger.** Tronquer ou passer à la ligne est souvent un choix de l'autrice.

## 1. Relever les valeurs affichées

Un tableau : valeur, d'où elle vient, limite (modèle Pydantic, `maxlength`, colonne SQL), peut-elle être absente ?
Ne pas oublier les compteurs, durées, libellés de boutons, infobulles, `aria-label`, et la longueur des listes.

Fini quand chaque valeur affichée a une limite ou « aucune limite trouvée ».

## 2. Construire le pire cas

| Donnée | Valeurs à essayer |
|---|---|
| Titre d'un morceau | `Don't Stop The Music (feat. Somebody) - Extended Club Mix Remastered 2024` ; `X` ; un seul mot long ; `夜に駆ける` ; `Ça m'énerve` (accents coupés par un interligne serré) |
| Artistes | 8 artistes sur un titre ; aucun ; deux morceaux au même titre |
| Nom d'un set | 100 caractères (la limite) ; 100 sans espace ; 1 lettre ; emoji ; deux sets du même nom |
| BPM, tonalité | absents (morceau pas analysé) ; 59,9 ; 199,9 ; corrigés par moi |
| Analyse | tous les statuts dans la même liste, dont `not_requested` et sans extrait |
| Longueur du set | 0, 1, 2 morceaux ; 101 (glisser de la courbe coupé) ; environ 560 (le plus long vrai set) |
| Enchaînements | tous refusés, dont plus de 60 (rayures courtes du disque) ; aucun refusé ; tous inconnus ; un seul (accord du pluriel) |
| Tonalités | une seule pour tout le set ; les 24 ; aucune connue (disque, lumière, roue) |
| Durée, créneau | 0 min ; plus de 24 h ; créneau plus court qu'un morceau |
| Textes libres | commentaire de 500 caractères ; `<b>gras</b>` et `&amp;`, à afficher tels quels |
| Réponse de l'API | lente ; vide ; erreur 500 ; 404 ; 401 |

Répartir les cas sur plusieurs lignes d'une même liste, comme dans la vraie vie.

## 3. Afficher

- **Navigateur disponible** : un intercepteur HTTP **temporaire** côté front renvoie ces données. Le supprimer à la
  fin et vérifier avec `git status` qu'il n'en reste rien.
- **Pas de navigateur** : monter le composant dans un test avec ces données, vérifier le contenu, et dire que la mise
  en page est **déduite du CSS**, pas vue.

Regarder à 320, 375 et 1280 px, et avec le texte agrandi à 200 %. À chaque largeur, mesurer le débordement :
`document.documentElement.scrollWidth` doit être égal à `innerWidth`.

Fini quand chaque ligne applicable a été vue à chaque largeur.

## 4. Reconnaître la panne

| Ce qu'on voit | Cause habituelle | Correction |
|---|---|---|
| Le texte sort de sa case | enfant flex ou grille en `min-width: auto` | `min-width: 0`, ou `minmax(0, 1fr)` |
| Mot long qui dépasse | aucun endroit où couper | `overflow-wrap: anywhere` (pas `word-break: break-all`) |
| Bouton poussé hors de la ligne | le texte a pris toute la place | `min-width: 0` sur le texte, `flex-shrink: 0` sur l'action |
| Disque ou rond écrasé en ovale | élément flex qui rétrécit | `flex-shrink: 0` |
| Page plus large que l'écran | grand disque qui déborde | rogner sur `:host` de `App`, déjà en place : chercher ce qui y échappe |
| « 1 morceaux », « 0 enchaînement(s) » | pluriel en dur | accorder selon le nombre |
| `null`, `NaN`, « undefined BPM » | valeur absente pas prévue | « — », comme `app-key-label` |
| Texte coupé sans moyen de le lire | points de suspension seuls | `title`, ou laisser passer à la ligne |
| Liste de 500 lignes qui rame | tout est rendu | mesurer d'abord, puis proposer de paginer |

Ne jamais tronquer un BPM, une tonalité ni une durée : on les compare.

## 5. Rapport, puis s'arrêter

- **Ce qui casse**, le pire d'abord : gravité (**cassé** = illisible ou inaccessible ; **laid** ; **fragile** = à un
  pas de casser), valeur, effet, correction, `fichier:ligne`.
- **À décider** : ce qui a plusieurs bonnes réponses, avec une recommandation.
- **Ce qui tient** : les cas essayés sans problème, et ceux qui n'ont pas été vus à l'écran.

Corriger ce que l'autrice choisit. Chaque panne corrigée laisse un test dans le `.spec.ts` quand le DOM permet de la
voir ; une panne de mise en page se revérifie à l'écran.
