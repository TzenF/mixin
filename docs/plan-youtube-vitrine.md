# Plan : écoute par YouTube, puis vitrine en ligne

> Écrit le 12/12/2026, à lancer plus tard, **un lot à la fois**. Fait : lots 1 à 3 (13/12/2026), lots 5, 6 et 7 (15/12/2026) ; lot 4 abandonné.
> **Lot 8 fait, sauf la publication** (dépôt public et Pages à activer par l'autrice ; licence MIT choisie le 15/12/2026).
> À chaque fin de lot : tests, lint, build, essai dans le navigateur, message de commit proposé, puis **on s'arrête**.

## Décisions de l'autrice

- **En local** : tout reste (Explorer et analyse par Deezer, import et export Spotify), sauf **l'écoute : YouTube**
  à la place des extraits Deezer.
- **Vitrine en ligne** : son set, sa réserve et YouTube. Ni Deezer, ni Spotify, ni Explorer, ni import.
- **Set de la vitrine : « pop-dance/house gp »** (15 titres, environ 49 min, 116 à 132 BPM).
- Le bouton « Écouter l'enchaînement » est retiré : ne pas le remettre.
- **BPM et tonalités de la vitrine** (13/12/2026) : relevés par l'autrice sur **ses propres fichiers**. Jamais les
  mesures faites sur les extraits Deezer, contraires à leurs conditions.
- **Réserve de la vitrine** (13/12/2026) : uniquement des morceaux de ses playlists « dancehall/urbain »,
  « multi-genre/rotate » et « vib ». L'appli locale, elle, continue de proposer tous ses morceaux.
- **Entrée de l'appli** (15/12/2026) : une landing page (but du projet), puis une page de connexion à deux choix,
  « moi » ou « démo ». Après connexion, le même accueil qu'aujourd'hui, avec les données du compte.
  **« Moi » ne marche qu'en local** : sa base (titres Spotify, mesures faites sur les extraits Deezer) ne va jamais
  en ligne. Le bouton « Moi » s'affiche aussi en ligne, mais y est verrouillé : un clic dit que ce compte est
  réservé à l'auteur et tourne sur son ordinateur, puis propose la démo. Le vrai verrou est côté serveur : en
  ligne, les routes Spotify ne sont pas montées, donc personne ne peut s'y connecter, même en contournant le bouton.

- **Démo statique** (15/12/2026, remplace le serveur en ligne) : le site en ligne est le front seul, sur GitHub
  Pages, sans serveur, sans base et sans clé YouTube. Données de la démo **en dur** dans le front ; les
  modifications vivent **en mémoire** : recharger la page remet tout à zéro. La règle d'enchaînement reste
  écrite **une seule fois, en SQL** : l'export calcule toutes les paires avec `transition` et
  `transition_score`, le navigateur ne fait que lire. « Où insérer », qui dépend de l'ordre du set en
  cours, est caché dans la démo. Les **ponts et chemins**, d'abord écartés pour la même raison, y sont depuis le
  23/12/2026 : ils ne dépendent que des deux morceaux, tout est donc calculé d'avance. Le code serveur des lots 6 et 7 (mode vitrine, copie par visiteur,
  limite par adresse) est supprimé. Le front des lots 7 (landing, connexion, à propos, appli réduite) reste.

## Règles de YouTube à tenir partout (lues le 12/12/2026)

- Vidéo visible pendant toute l'écoute, 200 × 200 px au moins, **rien devant** ; jamais de son seul.
- Pas de téléchargement, pas d'extraction du son, pas d'analyse.
- Dire que BPM et tonalités ne viennent pas de YouTube. Page de confidentialité pour le site en ligne.
- Ce que l'API de recherche renvoie s'efface ou se **revérifie** au bout de 30 jours : en local, le worker revérifie, et
  une vidéo se garde tant qu'elle marche. Un lien collé à la main n'est pas concerné.

## Partie 1 : YouTube dans l'appli

### Lot 1. La vidéo d'un morceau (back, environ 4 h) : fait le 13/12/2026

Vidéo partagée par tous les utilisateurs (une ligne par morceau). `GET` sans vidéo : 404 avec `reason: no_video`.

- `db/migrations/015_track_video.sql`, idempotente : table `track_video` (`track_id` clé primaire avec suppression en
  cascade, `video_id` 11 caractères, `origin` = `manual` ou `search`, `found_at`). Table à part plutôt que
  `track_external_id` : là-bas, un identifiant ne sert qu'à un morceau, or deux versions en base peuvent partager
  la même vidéo. L'appliquer sur la base de dev et mettre à jour `db/test_fixtures.sql` si besoin.
- `domain/youtube_link.py` : identifiant tiré d'un lien (`watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `music.`),
  sans requête, hôtes vérifiés ; même modèle que `domain/deezer_link.py`.
- `adapters/video_repository.py` : lire, enregistrer, effacer. Une vidéo `search` de plus de 30 jours est ignorée.
- Routes : `GET /tracks/{id}/video` (404 avec une raison si aucune), `PUT` (lien collé, 422 si ce n'est pas YouTube),
  `DELETE`.
- Tests : liens valides et pièges (autre site, identifiant trop court), dépôt, routes, vidéo trop ancienne.

### Lot 2. Le lecteur partout (front, environ 8 h) : fait le 13/12/2026

Choix faits : sur téléphone, la vidéo occupe le bas de l'écran et la feuille d'ajout se pose au-dessus ; image de
200 px de haut sous 56rem de hauteur d'écran, 480 px de large sinon ; le son continue d'une page à l'autre.
Pas testé : publicité, vrai téléphone, Safari.

- `core/youtube-player.service.ts` : celui de l'essai, rendu global. Il garde les mêmes signaux (`current`, `state`,
  `progress`, `error`, `toggle`, `stop`) ; la vidéo vient de `GET /tracks/{id}/video`. Il **remplace** le contenu
  d'`AudioPlayerService` (même nom : disque, égaliseur, lumière, accueil et listes ne changent pas).
- `shared/video-player/` : le cadre en bas à droite, posé une fois dans `app.html` pour survivre au changement de page.
  Titre et « Fermer » au-dessus. Réserver sa place pour ne pas couvrir la liste, ni le panneau d'ajout d'un set
  (feuille du bas sur petit écran : à régler, les deux veulent le même endroit).
- « Changer la vidéo » dans ce cadre : champ pour coller un lien. Aussi affiché quand il n'y a pas de vidéo, ou
  qu'elle est bloquée (codes 100, 101, 150).
- Lecture refusée par le navigateur (Safari) : si rien ne démarre en 4 s, écrire « Clique sur la vidéo pour la lancer ».
- `noPreview` disparaît de `play-button`, `pick-row`, `add-panel`, `bridge-finder`, `set-disc`, `track-browser`,
  `home`, `suggestions`, `playlist-detail` : un morceau sans extrait Deezer peut avoir une vidéo. Le statut d'analyse
  « Pas d'extrait » reste affiché. Infobulle de ▶ : « Écouter sur YouTube ».
- Supprimer : page et route d'essai, `demo-set.ts`, `AUDIO_FACTORY`, `GET /tracks/{id}/preview`, `services/preview.py`
  et leurs tests. **Garder** ce que l'analyse utilise dans `deezer_client.py`. Les temps en base
  (`track_analysis.beats`) restent ; leur code de lecture peut partir avec la route.
- Tests : reprendre ceux de l'essai ; changement de page pendant la lecture ; morceau sans vidéo ; lien collé.
- Navigateur : accueil, un set, Morceaux, Explorer, suggestions ; téléphone 360 et 375 px ; petite fenêtre.
- Docs : `inventaire.md`, `pieges.md` (écoute), `skills/tdd/mocking.md`.

### Lot 3. Recherche automatique (local seulement, environ 4 h) : fait le 13/12/2026

Mesure sur 20 titres connus (hors base de l'autrice), jugée aux titres des vidéos : le premier résultat est le bon
18 fois. Règle ajoutée : le titre doit y être, les autres versions (remix, live…) passent après ; sinon, on demande un
lien. Vidéo bloquée : l'appli essaie la suivante. Les blocages venaient surtout de l'adresse `127.0.0.1` : l'appli
s'ouvre maintenant sur `localhost`. Durée et chaîne « Topic » : pas utilisées, à revoir après le point d'arrêt si les mauvaises vidéos sont fréquentes.

- **L'autrice crée la clé** : projet Google Cloud, « YouTube Data API v3 » activée, clé limitée à cette API. Dans
  `.env` (`YOUTUBE_API_KEY`), `.env.example` vide, `docker-compose.yml`, `config.py`. Jamais dans le chat.
- `adapters/youtube_search.py` avec `httpx`, déjà présent : `search.list`, `type=video`, `videoEmbeddable=true`,
  `videoSyndicated=true`, « artiste titre ». Ne pas écrire la clé dans les logs (elle est dans l'URL).
- Au premier ▶ sans vidéo connue : chercher, enregistrer (`origin = search`), jouer. Jamais de recherche en masse.
- **100 recherches par jour** par défaut. Quota atteint : message clair et champ pour coller un lien. Sans clé :
  même chose, l'appli marche.
- Choix de la vidéo : d'abord le premier résultat. Mesurer sur 20 morceaux d'un set fictif combien sont les bons,
  **avant** d'inventer des règles (chaîne « Topic », durée proche, pas de « live »).
- **Effacer** chaque jour les vidéos `search` de plus de 30 jours (cron du worker) : le lot 1 les ignore à la
  lecture, mais la ligne reste en base. Remplacé le 13/12/2026 : elles sont revérifiées et gardées si elles marchent.
- Tests : faux YouTube, quota, aucun résultat, vidéo de plus de 30 jours redemandée, lien collé jamais écrasé.

**Point d'arrêt : l'autrice utilise l'appli quelques jours** (pubs, vrai téléphone, Safari, mauvaises vidéos).

## Partie 2 : la vitrine

### Lot 4. Analyser un fichier : abandonné le 13/12/2026

Les valeurs sont saisies par l'autrice : déposer un fichier dans l'appli pour le mesurer ne sert plus.

### Lot 5. Contenu (autrice, puis environ 3 h) : fait le 15/12/2026

- Set : « pop-dance/house gp », déjà choisi. D'après l'autrice, ses valeurs sont les mêmes que celles de Mixin pour
  ses titres ; reste à saisir le n° 8, que Mixin n'a pas su mesurer.
- Réserve : au 13/12/2026, les trois playlists font 92 morceaux, dont 60 s'enchaînent avec le set (demi-tempo et
  double tempo non comptés) ; chaque titre mesuré du set y a au moins 5 suggestions. Les 32 autres ne servent pas.
- Autrice : remplir `spikes/vitrine/data/reserve.csv` (hors du dépôt) : morceaux gardés, BPM et tonalité relevés,
  lien YouTube choisi à la main (la vitrine, sans clé ni worker, ne peut pas revérifier une vidéo trouvée par la
  recherche).
  Après le tri, vérifier que chaque titre du set garde des suggestions.
- Fait : liste remplie (75 morceaux, tous gardés), `make showcase-export` et `make showcase-load`, essayées dans une
  base vide jetable (15 titres, 60 en réserve, au moins 6 suggestions par titre du set). Le compte modèle a deux
  playlists, le set et « Réserve » : le lot 6 les copiera. `db/showcase/set.json` écrit le 15/12/2026 (vidéo du
  7e titre remplacée : l'ancienne était bloquée en France).
- Commande qui écrit `db/showcase/set.json` (titre, artistes, BPM, tonalité, durée, vidéo) et **refuse** un morceau
  sans vidéo, sans BPM ou sans tonalité. Titres et artistes relus à la main, pas copiés de Spotify ni de Deezer.
- Commande qui charge ce fichier dans une base vide. Vérifier chaque vidéo (lisible hors de YouTube).

### Lot 6. Mode vitrine, back (environ 8 h) : fait le 15/12/2026

- `SHOWCASE=true` dans `config.py`. Routes Spotify, Explorer, analyse, correction et changement de vidéo **non montées**
  (404), pas seulement cachées. Démarre sans worker, ni clé Spotify, ni clé YouTube.
- « Essayer la démo » (page de connexion, en ligne et en local) : utilisateur jetable (e-mail en `.invalid`), copie
  du set et session, avec les services existants.
  Un visiteur ne voit et ne modifie que sa copie ; les morceaux et mesures sont en lecture seule.
- « Réinitialiser » ; copies sans visite depuis 7 jours supprimées ; copies et appels limités par adresse IP.
- Tests : deux visiteurs ne se voient pas ; routes absentes ; nettoyage ; limite atteinte.
- Fait autrement : une copie vit **7 jours après sa création** (sa session aussi), aucune table ne gardant la dernière
  visite ; elle est effacée à la création suivante d'une démo (pas de worker en ligne). Limite par adresse : 10 démos
  par heure ; la limite générale des appels ira au reverse proxy (lot 8). Le front saura le mode par `GET /mode`.

### Lot 7. Mode vitrine, front (environ 8 h) : fait le 15/12/2026

- Le front demande à l'API s'il est en vitrine. Cachés : Explorer, import, export, « Corriger », connexion Spotify,
  « Changer la vidéo ». Restent : Sets et Morceaux.
- **Landing page** pour qui n'est pas connecté : le but du projet, comment ça marche, une capture, le lien vers le
  code, puis « Se connecter ». Page « À propos et confidentialité ».
- **Page de connexion** : « Moi » et « Essayer la démo ». En local, « Moi » lance la connexion Spotify actuelle ;
  en ligne, il est affiché mais verrouillé (message, puis la démo). Après connexion : l'accueil actuel, sans
  changement, rempli avec les données du compte.
- **Changé le 22/12/2026** : la landing ouvre la démo en un clic (« Essayer la démo », `DemoStart`), avec une capture du
  set de la démo ; « Se connecter » n'y est plus qu'en local. En ligne, le menu reste vide tant que la démo n'est pas
  ouverte, et la page de connexion propose la démo en premier. Captures à refaire si la page d'un set change :
  `web/public/demo/apercu-set.webp` (1200 px) et `apercu-set-mobile.webp` (375 px), en « 2x ».
- Passer les skills `break-ui`, `mobile-native` et `no-ai-design-slop`.
- Fait : `AccessService` (`limited` = vitrine ou visiteur de la démo) cache aussi tout cela pour un visiteur en
  local ; garde `loggedIn` sur `/` (sinon la landing page) ; `/connexion`, `/a-propos` ; « Réinitialiser ma démo »
  dans le menu du compte ; tous les « Se connecter » mènent à `/connexion`. Pas fait : la capture d'écran de la
  landing page (au lot 9, avec celles du README) ; le lien « Voir le code » mène à un dépôt encore **privé**
  (à ouvrir au lot 8, avec la licence). En local, la démo répond « pas disponible » : la base de dev n'a pas de
  compte modèle.

### Lot 8. Démo statique sur GitHub Pages (environ 10 à 12 h) : fait le 15/12/2026, sauf la publication

- **Export** : `make showcase-static` lit `db/showcase/set.json` et calcule, avec les fonctions SQL `transition`
  et `transition_score`, toutes les paires de morceaux (75 × 75) ; écrit `web/src/app/demo/demo-data.json`
  (morceaux, playlists, vidéos, paires). Rejoué à chaque changement du contenu ou de la règle.
- **Faux serveur** dans le front : un intercepteur HTTP, actif seulement dans le build de démo, répond aux appels
  `/api/…` des pages Sets, Morceaux, suggestions et détail d'un set, à partir de ces données ; état en mémoire.
  « Essayer la démo » ouvre la session en mémoire ; « Réinitialiser » recharge la page.
- Cachés en démo, en plus du lot 7 : « où insérer », la notation des enchaînements (et les ponts, jusqu'au 23/12/2026).
- Supprimés : `SHOWCASE`, `/mode`, `/demo`, `DemoService`, `DemoRepository`, `RateLimiter`, les `local_router`
  (retour au montage d'avant), leurs tests et leur doc. Le build de démo sait qu'il l'est par sa configuration.
- **Publication** : workflow GitHub Actions qui construit le front (`--base-href /mixin/`, copie `404.html` pour
  les adresses profondes) et le publie sur Pages. À décider par l'autrice : dépôt public (Pages gratuit) et licence.
- Tests : le faux serveur répond comme le vrai (mêmes formes que l'API) ; une paire lue = celle du SQL.
- Fait autrement : « s'enchaîne avec mon set » (`playlist_fit`) **reste** : il ne fait que compter les paires
  compatibles, lues dans la table. Entre deux morceaux, l'onglet « Ce qui passe ici » propose ce qui suit le
  morceau d'avant (au lieu des ponts). Aussi supprimés : le chargement de la vitrine dans une base
  (`showcase-load`, `load_showcase`) et ses méthodes de dépôt. La démo marche aussi en local (« Essayer la démo »).
  Polices déplacées dans `web/src/fonts/` (chemin relatif). Reste : dépôt public, activer Pages (autrice). Licence : MIT, au nom de TzenF.
- Ajouté le 15/12/2026 (demande de l'autrice) : l'écart de BPM se règle aussi en démo (suggestions précalculées
  pour les 6 écarts, 89 ko compressé en tout, 127 depuis les ponts) ; ce qui manque reste visible : boutons grisés qui disent la vraie
  raison (`app-unavailable`), et aperçu avec capture réelle pour Explorer et l'import Spotify. Adresse des commits
  remplacée par l'adresse GitHub anonyme dans tout l'historique (push forcé à faire par l'autrice).

### Lot 9. Relecture (environ 3 h)

- Téléphone, Safari, deux ou trois personnes qui ne connaissent pas Mixin. README : lien, captures, choix techniques.

## Durée et risques

Environ 50 h au total, estimation grossière : trois semaines au rythme actuel. La partie 1 en fait 16.

| Risque | Parade |
|---|---|
| Publicité avant un morceau | À observer au lot 2 : les animations doivent attendre le morceau |
| Vidéo bloquée, supprimée, mauvaise version | Message clair et lien à coller ; liens vérifiés pour la vitrine |
| Petit écran : vidéo et panneau d'ajout au même endroit | À régler au lot 2, maquette rapide avant de coder |
| YouTube change ses règles ou son quota | Relire les conditions avant la mise en ligne |
| Trop peu de morceaux, suggestions vides | Choisir la réserve d'après le set, pas au hasard |

Hors de ce plan : comptes, import en ligne, « Colle ta liste », lecture automatique du morceau suivant.
