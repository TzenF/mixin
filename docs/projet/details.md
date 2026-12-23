# Mixin : les détails soignés

*English version: [details.md](en/details.md)*

Ce qui ne se voit pas au premier coup d'œil, mais a été pensé exprès. Chaque point renvoie au code qui le fait.

## Le disque, fait des données

- **La pochette d'un set est sa roue de Camelot.** Chaque morceau colore sa part du disque avec la teinte de sa
  tonalité, dans l'ordre du set (`shared/iris.ts`, `shared/iris-disc/`). Deux sets différents n'ont donc jamais le
  même disque, et un set qui reste dans les mêmes tonalités se voit d'un coup d'œil.
- **Une teinte = une tonalité, partout.** Deux tonalités voisines sur la roue ont des teintes voisines ; la
  majeure (B) est plus claire que la mineure (A). La même couleur sert au disque, à la tonalité écrite, au numéro
  du morceau et aux points de la roue (`shared/key-label/`).
- **Le grand disque d'un set se lit** (`shared/set-disc/`) : une barre par morceau dont la longueur suit le BPM,
  une rayure en zigzag à chaque saut de tempo, et le nom du set gravé autour de l'étiquette.
- **Le disque tourne pour amener le morceau en cours sous le bras de lecture.** Un clic sur une part du disque
  montre ce morceau dans la liste, qui s'allume un instant ; le disque se pilote aussi au clavier.
- **La lumière derrière chaque page** prend la teinte la plus présente de ce qu'elle montre, puis celle du morceau
  qui joue (`shared/hero/`).
- **En faisant défiler**, le titre se replie dans une barre fine sous le menu, avec un petit disque qui tourne
  pendant la lecture.

## Lire un set sans rien ouvrir

- **Seul le tempo alerte (⚠).** Une tonalité éloignée est une information, en gris. Ce choix vient d'une mesure sur
  quatre vrais sets : 69 enchaînements sur 112 étaient « hors règle » pour la tonalité seule, et sonnaient bien
  quand même ; le tempo, lui, était dans la tolérance de 92 à 97 % des fois.
- **Le nom d'un set prend la plus grande taille** qui garde son mot le plus long sur une ligne, et passe à la ligne
  après un « / » plutôt qu'au milieu d'un mot (`shared/set-title.ts`).
- **La courbe du BPM se modifie à la main** : glisser un point réordonne le set, au clavier aussi ; les nouveaux
  enchaînements s'affichent en pointillé jusqu'au rechargement, parce que la règle n'est écrite qu'en SQL et que le
  front ne la recalcule pas.
- **« Annuler » survit au rechargement** : le dernier état est gardé côté serveur, et annuler une seconde fois
  rétablit.

## Des mesures plutôt que des suppositions

- **Le bouton « inverser majeur/mineur »** existe parce que les tests de faisabilité ont montré l'erreur typique
  d'Essentia : sur 9 morceaux vérifiés, tonique juste 9 fois, mais mode (majeur ou mineur) confirmé 6 fois seulement.
  Un clic corrige le cas le plus fréquent. Neuf morceaux suffisent pour voir le défaut, pas pour annoncer un taux de
  réussite : la justesse sur un grand nombre de morceaux n'a pas été mesurée.
- **Une correction n'écrase jamais la mesure** : chaque source garde sa ligne, et la valeur affichée est choisie à
  la lecture. Annuler sa correction rend la mesure d'origine.
- **L'audio n'est jamais gardé** : l'extrait de 30 s est analysé puis supprimé, seuls les chiffres restent.

## Écouter

- **La vidéo suit d'une page à l'autre** sans s'interrompre.
- **La vidéo d'un morceau est cherchée à sa première écoute, puis gardée** ; si elle est bloquée,
  la suivante est essayée (`backend/app/services/video_search.py`).
- **Le lecteur rappelle que le BPM et la tonalité ne viennent pas de YouTube.**

## La démo

- **Les enchaînements de la démo sont calculés par le vrai SQL**, à l'avance, pour six tolérances de BPM : la démo
  ne peut pas mentir sur ce que fait l'application.
- **Chaque réponse du faux serveur est comparée à la vraie API**, champ par champ : renommer un champ côté serveur
  fait échouer la CI.
- **Ce qui manque reste visible, grisé, avec sa vraie raison** (juridique ou « version locale »), et l'Explorer
  comme l'import Spotify ont une page d'aperçu avec une capture réelle.
- **Le tempo et la tonalité de la démo sont relevés sur des fichiers audio personnels**, pas sur un service de
  streaming.

## Le code

- **La règle d'enchaînement n'est écrite qu'une fois**, dans deux fonctions SQL ; l'API, les suggestions et la
  démo l'appellent.
- **Aucune couleur ni taille en dur** dans les composants : tout vient des jetons et des mixins, et chaque
  composant tient sous 4 ko de style.
- **Pas de dépendance pour les graphiques** : courbe, roue et disques sont dessinés en SVG à la main.
- **Les polices sont servies par le site**, sans Google Fonts, sous licence OFL.
