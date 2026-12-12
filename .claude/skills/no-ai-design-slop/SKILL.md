---
name: no-ai-design-slop
description: Repère et retire les clichés d'interface « faite par une IA » et les choix visuels sans raison. À utiliser en créant ou en modifiant une page, un composant ou un style de Mixin, ou pour un audit visuel.
---

<!-- Adapté de MengTo/Skills (no-ai-design-slop + audit-ai-design-slop, licence MIT, voir ../LICENSE-MengTo-skills) : traduit, fusionné, ajusté à la charte du projet. -->

# Sans clichés

Un cliché n'est ni une couleur, ni un dégradé, ni une carte : c'est un choix fait **par réflexe**, qu'on pourrait
coller tel quel dans une autre application.

La charte, `docs/design.md`, à lire d'abord, est déjà décidée : fond sombre, cyan, une teinte = une tonalité, disque par
page, capitales géantes, listes sans cadre. On la protège, on ne la rediscute pas. Le cyan sur noir est un cliché
connu : ce qui le justifie ici est qu'il reste **rare**.

## Le test du retrait

Pour chaque élément suspect :

1. Le nommer précisément (« halo sur un champ », pas « c'est chargé »).
2. Dire à quoi il sert : information, état, action, hiérarchie, identité de Mixin.
3. L'enlever en pensée. Rien n'est perdu ? Le supprimer.
4. Quelque chose est perdu ? La plus petite correction, avec les tokens et mixins existants.

Ne pas compenser un retrait par un nouvel effet.

## Ce qu'on cherche

**Couleur et lumière**
- Une teinte qui ne désigne pas une tonalité ; du cyan sur ce qui n'est ni une action, ni actif, ni en lecture.
- Plus d'un bouton `.accent` sur la page ; un halo ailleurs que là où la charte le réserve.
- Un état signalé par la couleur seule (un refus garde son ⚠).
- Plusieurs effets pour le même travail : bordure + ombre + halo + dégradé.

**Structure**
- Un cadre (`panel`) sur ce qui ne flotte pas ; un cadre dans un cadre.
- Une grille de cartes identiques ; un bloc qui répète le menu ou le titre.
- Une pilule qui n'est ni un bouton, ni un filtre, ni un état.
- Un disque décoratif, qui ne montre pas les données de la page.
- Trop d'air sur une page de travail : les morceaux du set doivent arriver vite, surtout sur téléphone.

**Texte**
- Surtitre, « · » entre les infos, flèche dans un bouton, emoji en guise d'icône : déjà retirés, ne pas les ramener.
- Une phrase d'aide qui répète le bouton ; une formule vague (« Optimise tes sets ») au lieu de ce que ça fait.
- Une erreur qui ne dit pas quoi faire ; un état vide sans action suivante.

**Mouvement**
- Une animation qui ne montre ni un état, ni une cause, ni un déplacement ; la même entrée sur tous les blocs.
- Pour un examen complet des animations : skill `/review-animations`.

**Vérité**
- Un chiffre, une courbe ou un disque qui ne vient pas de vraies données ; un bouton sans effet.

## En construisant

Une petite retouche ne devient pas un audit de la page. Avant de dire fini : regarder le **rendu** (ordinateur et
375 px), pas seulement le code, et vérifier le contraste (4,5:1 pour le texte). Sans navigateur, le dire.

## En audit (quand on le demande)

Ne rien modifier. Cinq à huit constats au plus, regroupés par cause, chacun avec une preuve (page, élément,
`fichier:ligne`) et son dommage concret :

| Priorité | Constat | Preuve | Dommage | Retirer ou corriger |
|---|---|---|---|---|

Priorités : **1** gêne une action ou la lecture, **2** affaiblit la hiérarchie ou l'identité, **3** finition. Finir par
**le** retrait qui améliorerait le plus l'écran, et par ce qui n'a pas été vu.
