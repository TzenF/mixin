# Charte visuelle et styles

> À lire avant de créer ou de modifier une page, un composant ou un style.

- Toutes les valeurs (couleurs, espacements, rayons, polices, largeurs) viennent de `web/src/styles/_tokens.scss`.
  **Aucune valeur en dur** dans un composant (`#fff`, `12px`…).
- Les motifs de style viennent de `web/src/styles/_mixins.scss` : `@use 'mixins' as m;` puis `@include m.panel;`.
  Un motif utilisé par deux composants **devient un mixin** dans `_mixins.scss`, avec un commentaire `///`.
- Couleurs = variables CSS (`var(--color-…)`), pour pouvoir changer de thème sans toucher aux composants.
- **Boutons de base définis une seule fois** dans `web/src/styles.scss` : `button` / `.button` (pilule à contour
  cyan), `.secondary` (contour discret), `.accent` (cyan plein et lumineux, **une** action phare par page) ; `.small` (taille compacte, à combiner :
  `class="secondary small"` pour les boutons texte d'une ligne de liste ou de tableau). Les pages ne les redéfinissent pas (sinon le même CSS
  est recopié dans chaque page et dépasse le budget de 4 ko). Un composant qui veut autre chose (carte cliquable,
  petit bouton ▶ ★…) le redéfinit dans son style, en fixant aussi son fond au survol.
- **Fonction absente de la démo** : jamais cachée sans rien dire quand elle compte ; bouton grisé `app-unavailable`
  (`aria-disabled`, même opacité qu'un bouton désactivé, curseur d'aide), qui donne au clic la **vraie** raison
  (légale ou « version locale »). Une page entière : `LocalPreviewPage`, avec une capture réelle de la version locale.
  Les petits outils répétés sur chaque ligne (Corriger, ⇄, Où le placer, notes) restent cachés : sinon la liste est grise.
- **Accessibilité** : un bouton répété sur chaque ligne porte le nom de son morceau (`aria-label="Retirer Summer"`,
  entrée `trackTitle` de ▶, ★ et « + Ajouter ») ; chaque partie d'une page a un titre (`h2`, `.visually-hidden` s'il
  n'a rien à dire à l'œil) ; « Aller au contenu » mène au `main` de la page (`App.skipToContent`).
- Transitions des contrôles (survol, focus, case cochée, `$duration-hover`) et règle « moins d'animations » écrites
  **une seule fois** dans `styles.scss` : un composant n'ajoute pas sa propre règle `prefers-reduced-motion`.
- Boutons et champs ont la même hauteur (`$control-height`, `$control-height-sm`, mixin `control`) ; les groupes
  d'actions utilisent le mixin `toolbar` (espacement par `gap`, pas de `margin-left` dans les boutons).
- Thème **sombre « platine »** (piste X des maquettes, appliqué le 11/12/2026 ; remplace le bleu et jaune temporaire) :
  une seule couleur vive, le cyan ; rouge-orangé réservé aux sauts de tempo (⚠) et aux
  erreurs, jamais à une tonalité éloignée (gris : une information). Exception (12/12/2026) : **une
  teinte = une tonalité**, la même partout (`shared/iris.ts`) : disques irisés, lumière derrière la page, tonalité
  écrite (`app-key-label`), numéro d'un morceau, points de la roue. Jamais de teinte pour autre chose. Une page =
  un disque fait de **ce qu'elle montre** (`app-hero`), un titre très grand, des listes sans cadre (filets fins) ;
  les cadres (`panel`) sont réservés à ce qui flotte (panneau d'ajout, infobulles, menus). **Texte foncé sur le cyan, jamais clair.** Halos
  (`--glow-sm`, `--glow-md`) réservés à l'action phare, à la page active et à ce qui joue :
  partout, ils deviennent un cliché (pas sur un cadre, un champ, un filtre coché ni une carte survolée).
  Retirés le 12/12/2026 (clichés d'interface « faite par une IA ») : surtitres, « · » entre les infos d'un morceau
  (`meta-line`), emoji en guise d'icône, flèche dans un bouton (sauf retour), grille de cartes qui répète le menu.
  Polices **Inter** (texte, chiffres tabulaires) et **Big Shoulders Display**
  (titres, boutons, menu, en capitales), fichiers dans `web/src/fonts/` (chemin relatif : le site en ligne est dans un sous-dossier), licences OFL dans `web/public/fonts/`, sans dépendance
  npm ni Google Fonts. **Pas de police à chasse fixe.** Maquettes : artefact « Design canvas » (piste X, CatalogueX,
  AccueilX).
