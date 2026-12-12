# CLAUDE.md

Plateforme web d'aide à la préparation de sets DJ : suggestions de morceaux compatibles (BPM + tonalité Camelot),
playlists exportées vers Spotify (visibles ensuite dans rekordbox), analyse audio maison.
Projet personnel et de portfolio, développé seule, 15–20 h/semaine. L'autrice est aussi la première utilisatrice.

## Règles absolues

1. **Ne jamais faire `git commit` ni `git push` sans autorisation explicite pour ce commit précis.**
   Même chose pour tout ce qui réécrit ou détruit l'historique ou des fichiers (`reset --hard`, `rebase`,
   `push --force`, suppression de branche, `checkout -- .`). À la fin d'une tâche : résumer les changements et
   **proposer** un message de commit, puis attendre.
2. **Demander avant d'ajouter une dépendance** (pip, npm, image Docker) : dire pourquoi, et ce qu'on ferait sans.
3. **Ne jamais modifier une migration existante** dans `db/migrations/` : ajouter un fichier numéroté.
4. **Aucun secret** dans le code, les logs ou les commits (jetons, Client ID, mots de passe) : `.env` uniquement.
5. **Ne jamais stocker d'audio** : les extraits sont analysés puis supprimés ; on garde seulement les chiffres.

## Façon de travailler

- Répondre en **français**. Code, commentaires, docstrings, messages d'erreur visibles et commits en français ;
  identifiants (variables, fonctions, tables) en anglais.
- Donner un avis **critique et direct** : signaler les mauvaises idées, les hypothèses non vérifiées, les limites.
  Ne pas valider une proposition juste pour aller dans le sens de la demande.
- **Vérifier avant d'affirmer** dès que ça touche une API externe (Spotify, Deezer…) : elles changent souvent.
- Petits pas : une fonctionnalité à la fois, testée, avant la suivante. Pas d'abstraction « pour plus tard ».
- Avant de dire « c'est fini » : `make lint` et `make test` passent. Dire clairement ce qui **n'a pas** été vérifié.
- Si une décision de ce fichier change, ou si on découvre un nouveau piège : **proposer** la mise à jour du
  CLAUDE.md dans la même tâche.

## Conventions de code

### Docstrings — sur chaque fonction
- **Chaque fonction, méthode et classe a une docstring d'une phrase simple** qui dit *ce qu'elle fait*
  (pas comment). Pas besoin de détailler chaque paramètre.
- Python : `"""…"""`. Vérifié automatiquement par ruff (règles D101–D103) en CI pour tout ce qui est public ;
  les fonctions privées (`_nom`) en ont une aussi, par convention. Exception : les `test_*`, dont le nom suffit.
- TypeScript : `/** … */` au-dessus de chaque classe, méthode, `computed` et fonction exportée.

### Réutiliser l'existant
- **Avant de créer** une fonction, un service, un composant, un style ou une requête : chercher s'il existe déjà
  (voir l'inventaire ci-dessous, puis `grep`). Étendre l'existant plutôt que dupliquer.
- Un même motif écrit deux fois → on le factorise (fonction, mixin, composant partagé).
- Ne pas recoder en Python ce que fait déjà une fonction SQL (`effective_features`, `suggest_tracks`), et
  inversement.

### Styles — tokens et mixins
- Toutes les valeurs (couleurs, espacements, rayons, polices, largeurs) viennent de `web/src/styles/_tokens.scss`.
  **Aucune valeur en dur** dans un composant (`#fff`, `12px`…).
- Les motifs de style viennent de `web/src/styles/_mixins.scss` : `@use 'mixins' as m;` puis `@include m.panel;`.
  Un motif utilisé par deux composants **devient un mixin** dans ce fichier, avec un commentaire `///`.
- Couleurs = variables CSS (`var(--color-…)`), pour permettre un thème sombre plus tard.
- **Boutons de base définis une seule fois** dans `web/src/styles.scss` : `button` / `.button` (pilule à contour
  cyan), `.secondary` (contour discret), `.accent` (cyan plein et lumineux, **une** action phare par page) ; `.small` (taille compacte, à combiner :
  `class="secondary small"` pour les boutons texte d'une ligne de liste ou de tableau). Les pages ne les redéfinissent pas (sinon le même CSS
  est recopié dans chaque page et dépasse le budget de 4 ko). Un composant qui veut autre chose (carte cliquable,
  petit bouton ▶ ★…) le redéfinit dans son style, en fixant aussi son fond au survol.
- Transitions des contrôles (survol, focus, case cochée, `$duration-hover`) et règle « moins d'animations » écrites
  **une seule fois** dans `styles.scss` : un composant n'ajoute pas sa propre règle `prefers-reduced-motion`.
- Boutons et champs ont la même hauteur (`$control-height`, `$control-height-sm`, mixin `control`) ; les groupes
  d'actions utilisent le mixin `toolbar` (espacement par `gap`, pas de `margin-left` dans les boutons).
- Thème **sombre « platine »** (piste X des maquettes, appliqué le 11/12/2026 ; remplace le bleu et jaune temporaire) :
  une seule couleur vive, le cyan ; rouge-orangé réservé aux refus. Exception (12/12/2026) : **une
  teinte = une tonalité**, la même partout (`shared/iris.ts`) : disques irisés, lumière derrière la page, tonalité
  écrite (`app-key-label`), numéro d'un morceau, points de la roue. Jamais de teinte pour autre chose. Une page =
  un disque fait de **ce qu'elle montre** (`app-hero`), un titre très grand, des listes sans cadre (filets fins) ;
  les cadres (`panel`) sont réservés à ce qui flotte (panneau d'ajout, infobulles, menus). **Texte foncé sur le cyan, jamais clair.** Halos
  (`--glow-sm`, `--glow-md`, `--glow-text`) réservés au titre, à l'action phare, à la page active et à ce qui joue :
  partout, ils deviennent un cliché (pas sur un cadre, un champ, un filtre coché ni une carte survolée).
  Retirés le 12/12/2026 (clichés d'interface « faite par une IA ») : surtitres, « · » entre les infos d'un morceau
  (`meta-line`), emoji en guise d'icône, flèche dans un bouton (sauf retour), grille de cartes qui répète le menu.
  Polices **Inter** (texte, chiffres tabulaires) et **Big Shoulders Display**
  (titres, boutons, menu, en capitales), servies depuis `web/public/fonts/` (licences OFL à côté), sans dépendance
  npm ni Google Fonts. **Pas de police à chasse fixe.** Maquettes : artefact « Design canvas » (piste X, CatalogueX,
  AccueilX).

### Python (backend)
- Annotations de type partout. Modèles Pydantic pour les entrées/sorties de l'API.
- **Le SQL vit uniquement dans `app/adapters/`** (dépôts comme `TrackRepository`). Routes, services et worker
  appellent un dépôt, jamais `db.fetch_*` directement.
- Paramètres SQL nommés (`%(x)s`) et castés quand ils vont vers une fonction SQL (`%(x)s::uuid`).

### Angular (frontend)
- Composants standalone, `signal` / `computed`, `inject()`, syntaxe `@if` / `@for`.
- **Pas de `any` ni de `$any`** : typer, ou dériver un `computed` qui renvoie le bon type.
- Une page = un dossier dans `features/`, chargé à la demande dans `app.routes.ts`.
- Appels HTTP uniquement via des services de `core/api/` ; toujours vers `/api/…` (proxy de dev).
- Les éléments testés portent un `data-testid`. Chaque composant a son `.spec.ts`.

## Inventaire de ce qui existe déjà (à réutiliser)

| Besoin | Utiliser |
|---|---|
| Convertir / parser une tonalité (`Fm`, `8A`, note + mode) | `app/domain/camelot.py` → `CamelotKey.parse`, `.from_pitch`, `.parallel()` |
| Contrat d'un service musical | `app/domain/music_provider.py` → `MusicProvider`, `ProviderTrack`, `ProviderPlaylist` |
| Requêtes SQL | `app/adapters/db.py` → `Database.fetch_all` / `fetch_one` (depuis un dépôt uniquement) |
| Plusieurs écritures atomiques | `Database.transaction()` → objet `Transaction` ; les dépôts acceptent un `Queryable` (base ou transaction) |
| Morceaux en base | `app/adapters/track_repository.py` → `TrackRepository` (dont `find_by_isrc`, `find_by_external_id`, `set_artists`) |
| Catalogue filtré (mes morceaux ou tous) | `TrackRepository.catalog(user, CatalogFilters)` ; routes `GET /tracks`, `GET /tracks/{id}` (`CatalogFilters.track_id`) |
| Utilisateurs, comptes musicaux | `app/adapters/user_repository.py` → `UserRepository` |
| Sessions de connexion | `app/services/sessions.py` → `SessionService` (dépôt : `SessionRepository`) |
| Playlists en base | `app/adapters/playlist_repository.py` → `PlaylistRepository` (dont `list_for_owner`, `get_for_owner`, `items_with_transitions`) ; routes `GET /playlists`, `GET /playlists/{id}` |
| Modifier mes playlists (créer, renommer, ajouter, réordonner, retirer, dupliquer, supprimer) | `app/services/playlist_editor.py` → `PlaylistEditor` (importée = modifiable comme les autres depuis le 12/12/2026 ; pas à moi → 404 ; ordre périmé → 422, via `api/errors.py`). Écritures : verrou `PlaylistRepository.lock` dans une transaction ; réglages (nom, créneau, part jouée) : `update(changes)` → `PlaylistRepository.update` (colonnes d'une liste fermée), `PATCH /playlists/{id}` (champ absent = inchangé) ; `remove_items` (tout ou rien, `POST /playlists/{id}/items/remove`) ; `add_track(…, position)` insère à une place (`POST /playlists/{id}/items` avec `position`), `insert_tracks` plusieurs d'un coup, tout ou rien (`POST /playlists/{id}/items/batch`) ; tout passe par `PlaylistRepository.insert_items` |
| Annuler / rétablir la dernière modification d'une playlist | table `playlist_undo` (migration 010, une ligne par playlist) ; `PlaylistRepository.save_undo` (appelé par chaque écriture de `PlaylistEditor`), `.undo`, `.undo_info` ; `PlaylistEditor.undo` ; route `POST /playlists/{id}/undo` (409 si rien) ; champ `undo` du détail ; `PlaylistService.undo`, bouton dans la page de détail |
| Journal des imports | `app/adapters/import_job_repository.py` → `ImportJobRepository` |
| Appel HTTP vers une API externe | `app/adapters/http_retry.py` → `request_with_retry` (gère les 429 / `Retry-After`) |
| Chiffrer un jeton avant stockage | `app/adapters/token_cipher.py` → `TokenCipher` (clé `TOKEN_ENCRYPTION_KEY`) |
| Jeton Spotify valide pour un utilisateur | `app/services/spotify_connection.py` → `SpotifyConnection.access_token(user_id)` |
| Lire Spotify, y créer / remplacer une playlist | `app/adapters/spotify_provider.py` → `SpotifyProvider` (`create_playlist`, `replace_playlist_items`, `playlist_url`, `find_track_by_isrc`) |
| Exporter une playlist vers Spotify | `app/services/playlist_export.py` → `PlaylistExporter` (lien gardé dans `playlist_export` ; morceau sans identifiant Spotify cherché par ISRC, identifiant gardé dans `track_external_id`) ; route `POST /playlists/{id}/export/spotify` |
| Importer une playlist | `app/services/playlist_import.py` → `PlaylistImporter` ; modifiée ici depuis son import (`playlist.imported_at` < `updated_at`, migration 013) → 409 `PlaylistEditedError`, sauf `?replace=true` ; un réimport s'annule (action `import`). Son export crée une **nouvelle** playlist Spotify, l'originale n'est jamais réécrite |
| Lancer une analyse | `app/adapters/queue.py` → `TaskQueue.enqueue_analysis` (déjà dédoublonné) ; morceau `not_requested` (source manuelle de l'Explorer) : `services/analysis_request.py` → `AnalysisRequester.request(ids)` (passe en `pending` puis met en file ; après le commit), bouton « Analyser » = `POST /tracks/{id}/analysis` ; aussi déclenché par l'import Spotify, une source automatique, l'ajout en playlist (`PlaylistEditor.insert_tracks`) et en favori |
| Analyser un morceau (exécuté par le worker) | `app/services/track_analysis.py` → `TrackAnalyzer` |
| Relancer les morceaux en attente | `make analyze-pending` → `track_analysis.enqueue_pending` ; morceaux analysés sans leurs temps : `make analyze-beats` → `enqueue_missing_beats` |
| Savoir si on est en production | `Settings.is_production` (`ENVIRONMENT`) |
| Extrait Deezer par ISRC | `app/adapters/deezer_client.py` → `DeezerClient` (`DeezerUnavailableError` = réessayer plus tard) |
| Valeurs Essentia en base | `app/adapters/analysis_repository.py` → `AnalysisRepository` ; temps de l'extrait (`track_analysis.beats`, migration 011, valables pour `beats_deezer_id` seulement) : `.beat_grid(track, deezer_id)` (temps + BPM Essentia de ce même extrait, `BeatGrid`), `.done_without_beats` |
| Corriger un morceau pour moi (BPM, tonalité, annuler) | `services/track_correction.py` → `correct` (`CorrectionChanges`), `flip_mode` ; `AnalysisRepository.personal_correction`, `.save_personal_correction`, `.effective_key` ; route `PATCH /tracks/{id}/correction` (champ absent = inchangé, `null` = annuler) |
| Test d'une route qui exige une session | fixture `logged_in_client` (`tests/conftest.py`) |
| Dépendances de route | `app/api/deps.py` → `get_db`, `get_queue`, `get_track_repository`, `get_current_user_id` (exige une session) |
| Erreur de service musical → HTTP | `app/api/errors.py` (404 / 401 / 502, déjà branché) |
| Valeur BPM/tonalité à afficher | SQL `effective_features(user)` |
| Règle d'enchaînement entre deux morceaux | SQL `transition(a_bpm, a_num, a_letter, b_bpm, b_num, b_letter, tolerance)` (migrations 003–004) : utilisée par `suggest_tracks`, `bridge_tracks` et les playlists ; score d'un enchaînement : SQL `transition_score` (006) ; ligne Python `TransitionRow` (`track_repository.py`), modèle d'API `Transition` (`api/transitions.py`) |
| Morceaux compatibles | SQL `suggest_tracks(user, seed, tolerance, limit)`, via `TrackRepository.suggestions` (filtre « mes morceaux » appliqué avant la limite) |
| Chemin de A à B (1 à 4 morceaux) | SQL `transition_edges(user, ids, tolerance)` (graphe des enchaînements compatibles) via `TrackRepository.transition_graph` / `.transitions_between` ; recherche `app/domain/set_path.py` → `find_paths` ; `services/set_path.py` → `PathFinder` ; route `GET /tracks/{a}/paths/{b}` ; front `CatalogService.paths`, `PlaylistService.insertTracks`, dans `bridge-finder` |
| Courbe du BPM d'une playlist (SVG, sans dépendance) | `web/src/app/features/playlists/playlist-curve/` (segments colorés par `describeTransition`, ⚠ sur les refusés, survol et clavier, largeur mesurée par `ResizeObserver`) ; glisser un point réordonne (`editable`, sortie `moved` → `PlaylistDetailPage.moveItem`, partagé avec la liste ; clavier Espace / flèches / Entrée ; aperçu : enchaînements nouveaux en gris pointillé jusqu'au rechargement, la règle n'étant écrite qu'en SQL) ; jetons `$chart-stroke-width`, `$chart-hairline`, `$chart-ring-width`, `$chart-dash`, `$width-tooltip` |
| Roue de Camelot d'une playlist (SVG, sans dépendance) | `web/src/app/features/playlists/camelot-wheel/` (tonalités jouées, un trait par paire, épaisseur = passages répétés, rouge + ⚠ si tonalité incompatible, début / fin) ; à côté de la courbe (`.charts` dans la page de détail) |
| Durée du set, tenir le créneau | `playlist.slot_minutes`, `.played_percent` (migration 009) ; `app/domain/set_cut.py` → `suggest_cuts`, `set_quality` ; `services/set_duration.py` → `SetCutter` ; route `GET /playlists/{id}/cut-proposal` ; front `web/src/app/shared/duration.ts` (`formatDuration`, `formatClock`, `playedDuration`), composant `features/playlists/set-duration/` |
| Carte de ma bibliothèque | `TrackRepository.library_map` ; route `GET /tracks/library-map` ; page `/catalog/map` (`/library` y redirige), `web/src/app/features/library/` (`key-heatmap`, `bpm-histogram`) ; `CatalogService.libraryMap` |
| Géométrie de la roue de Camelot (front) | `web/src/app/shared/camelot-geometry.ts` → `CAMELOT_KEYS`, `ringOf`, `wheelPoint` (roue des playlists et carte de chaleur) |
| Proposer un ordre pour une playlist | `app/domain/reorder.py` → `best_order`, `order_quality` ; `services/playlist_reorder.py` → `PlaylistReorderer` ; route `GET /playlists/{id}/order/proposal` (appliquer = `PUT /playlists/{id}/order`) ; front `PlaylistService.proposeOrder`, composant `features/playlists/order-proposal/` |
| Plusieurs morceaux par identifiant (valeurs vues par moi) | `TrackRepository.by_ids(user, ids)` |
| Morceau pont entre A et B | SQL `bridge_tracks(user, a, b, tolerance, limit)` (score = le plus faible des deux enchaînements), via `TrackRepository.bridges` ; route `GET /tracks/{a}/bridges/{b}` ; front `CatalogService.bridges`, composant `features/playlists/bridge-finder/` (dans le panneau d'ajout ; `[compatible]` : sans recherche de chemin) |
| SQL partagé du dépôt des morceaux | `track_repository.py` → `_ARTISTS_SQL` (artistes dans l'ordre), `_MINE_SQL` (« mes morceaux » = mes playlists + mes favoris), `_FAVORITE_SQL`, `_FAVORITES_ONLY_SQL` |
| Favoris | `TrackRepository.set_favorite` ; routes `PUT` / `DELETE /tracks/{id}/favorite` ; champ `favorite` et filtre `favorites=true` (catalogue, suggestions) |
| Styles | `web/src/styles/_tokens.scss`, `_mixins.scss` (`page`, `panel`, `display-text` (police de titre en capitales), `open-row` (ligne de liste sans cadre), `bare-button` (bouton sans cadre), `meta-line` (infos séparées par l'espace), `status`, `reset-list`, `control`, `button-primary`, `button-secondary`, `button-accent`, `button-small`, `icon-button`, `icon-button-on`, `toolbar`, `card-button`, `badge`, `status(success | danger | accent)`, `progress-bar`, `field`, `filter-bar`, `checkbox-label` (case à cocher et libellé sur une ligne), `focus-ring`, `text-muted`, `text-danger`, `transition-kinds` (texte d'un enchaînement), `chart-transition-color(propriété)` (trait / flèche / légende d'un enchaînement dans un graphique), `chart-figure` (titre d'un graphique, sans cadre), `chart-tooltip`, `chart-row` (graphiques côte à côte, `.grow`), `heat-step(propriété)` (paliers d'une carte de chaleur)) ; gamme `--color-seq-1` à `5` (cyan, du sombre au lumineux, validée sur fond sombre) ; jetons `$font-size-xs`, `$font-display`, `$radius-row` / `-card` / `-pill`, `--color-surface-raised`, `--color-border-strong` (contour d'un champ, 3,4:1) |
| Message d'erreur d'API (front) | `web/src/app/core/api/api-error.ts` → `apiErrorMessage` |
| Session côté front | `web/src/app/core/api/auth.service.ts` → `AuthService`, `SPOTIFY_LOGIN_URL` |
| Menu principal | `web/src/app/app.ts` → `NAV_LINKS` : Sets, Morceaux, Explorer (ajouter une page ici et dans `app.routes.ts`) |
| Menu du compte (rond en haut à droite) | `web/src/app/shared/account-menu/` : Mon compte (à venir), Spotify, état des services, déconnexion (`RELOAD_HOME` recharge l'accueil) |
| Onglets Liste / Carte de « Morceaux » | `web/src/app/shared/track-views/` (`/catalog`, `/catalog/map`) |
| Sources de l'Explorer (front) | `web/src/app/core/api/explore.service.ts` → `ExploreService` |
| Playlists côté front | `web/src/app/core/api/playlist.service.ts` → `PlaylistService` |
| Playlist « en cours » (front) | `web/src/app/core/current-playlist.service.ts` → `CurrentPlaylistService` (pas de réglage : ouvrir un set ou le choisir sur l'accueil suffit ; sinon le plus récent ; `select(id, trackIds?)`, `add(trackId, position?)`) ; pour les tests des pages : `FakeCurrentPlaylistService` (`current-playlist.service.fake.ts`) |
| Haut de page avec son disque et sa lumière (front) | `web/src/app/shared/hero/` (`[keys]` = tonalités de ce que la page montre, `[lit]` = teinte qui éclaire, `tall`, contenu projeté, élément `disc` pour remplacer le disque ; `[compactTitle]` : barre fine fixée sous le menu une fois l'en-tête sorti de l'écran, calée sur `--topbar-height` publiée par `App`) |
| Tonalité écrite dans sa couleur (front) | `web/src/app/shared/key-label/` (`[key]`) |
| Nom d'un set en très grand (front) | `web/src/app/shared/set-title.ts` → `titleSize`, `breakable` |
| Grand disque d'un set (accueil, page d'un set) | `web/src/app/shared/set-disc/` (`[items]`, `(picked)` = morceau cliqué, `[(place)]` = morceau sous le bras : barres = BPM, rayures = refus, marques courtes au-delà de 60 ; clic, clavier) ; disque seul : `web/src/app/shared/iris-disc/` (`[keys]`, `[turn]`, variable CSS `--needle`) ; couleurs : `web/src/app/shared/iris.ts` (`hueOf`, `keyColor`, `irisGradient`, `placeAngle`, `mainHue`) ; tonalités de tous mes sets : `PlaylistRepository.keys_for_owner`, `GET /playlists/keys` |
| Ajouter un morceau sans quitter le set | `web/src/app/features/playlists/add-panel/` (`[after]` = `item_id` d'avant, null = ouverture ; « Ce qui passe ici » = `bridge-finder` entre deux morceaux, suggestions en fin ; mes morceaux ; découvertes) ; ligne d'un morceau proposé : `pick-row/` ; ligne d'enchaînement : `transition-row/` (note visible après l'écoute : `[afterListening]` de `transition-rating`) |
| Bouton ★ / ☆ (front) | `web/src/app/shared/favorite-button/` |
| Égaliseur sur ce qui joue (front) | `web/src/app/shared/equalizer/` (Catalogue, Explorer, playlist) |
| Élément qui vient d'arriver (s'allume puis s'éteint) | classe globale `.arrived` (`styles.scss`), posée par `PlaylistDetailPage.arrived` (éléments nouveaux au rechargement) |
| URL d'un extrait Deezer (à l'écoute, jamais stockée) | `services/preview.py` → `PreviewService` ; route `GET /tracks/{id}/preview` (`no-store`, 404 avec `reason`, 503 si Deezer flanche ; `beat_grid` = temps et BPM Essentia de ce même extrait, sinon null) ; `DeezerClient.get_track`, `preview_expiry` |
| Lecture des extraits (front, un seul son à la fois) | `web/src/app/core/audio-player.service.ts` → `AudioPlayerService` (`toggle`, `toggleTransition`, `transitionMode` calé / fondu, `AUDIO_FACTORY`, `AUDIO_CONTEXT_FACTORY`, `AUDIO_LOADER`) ; pour les tests : `FakeAudioPlayerService` |
| Calage d'un enchaînement sur le tempo (front) | `web/src/app/shared/beat-sync.ts` → `planSyncedTransition` (null au-delà de 2 % d'écart), `gridMatchesBpm`, `BEAT_SYNC` ; joué en Web Audio par `AudioPlayerService` |
| Notes des transitions (1 à 5, commentaire) | `app/adapters/rating_repository.py` → `RatingRepository`, `RATING_JOIN_SQL` (ma note dans les playlists et les suggestions : `my_rating`) ; routes `PUT` / `DELETE /transitions/{a}/{b}/rating`, `GET /transitions/ratings/count` |
| Noter un enchaînement (front) | `web/src/app/core/api/rating.service.ts` → `RatingService` ; composant `web/src/app/shared/transition-rating/` (mis en avant après l'écoute : `AudioPlayerService.lastFinished`) |
| Boutons ▶ / ⏸ et « Écouter l'enchaînement » | `web/src/app/shared/play-button/`, `web/src/app/shared/play-transition-button/` (`TRANSITION_DISCLAIMER`) |
| Bouton « Corriger » (BPM ×2 / ÷2, tonalité, annuler) | `web/src/app/shared/track-correction/` (émet le morceau corrigé) |
| Bouton « + Ajouter », rappel « Tu ajoutes à … » | `web/src/app/shared/add-to-playlist/`, `web/src/app/shared/current-playlist-bar/` |
| Libellés et texte d'un enchaînement, écart de BPM signé (front) | `web/src/app/shared/key-moves.ts` → `KEY_MOVE_LABELS`, `formatBpmChange`, `describeTransition` |
| Playlist en texte (TXT détaillé ou tracklist) | `web/src/app/shared/playlist-text.ts` → `playlistText`, `playlistFileName` (généré côté front : pas de route API) |
| Explorer : sources (tops, éditoriales Deezer) | `app/adapters/explore_repository.py` → `ExploreRepository` ; `services/explore.py` → `ExploreSync` (tâche worker `sync_explore_source`, cron quotidien 5 h UTC) ; routes `GET /explore/sources`, `POST /explore/sources/{id}/refresh` ; ajout par lien `ExploreSync.add_source` (`POST /explore/sources`, refus 422 `InvalidSourceError`) ; retrait de mes sources `ExploreRepository.remove` (`DELETE /explore/sources/{id}`) ; analyse automatique ou sur demande par source (`explore_source.auto_analyze`, migration 012 : Top France et Top Worldwide sur demande ; `ExploreSync.set_auto_analyze`, `PATCH /explore/sources/{id}`, réglage partagé) ; morceaux d'une source = `GET /tracks?source=…&scope=all&sort=rank` |
| Enregistrer des morceaux venus d'un service (ISRC, puis identifiant) | `services/track_import.py` → `save_provider_tracks` (import Spotify et Explorer ; crée en `not_requested` : l'appelant demande l'analyse) |
| Lire une playlist publique Deezer | `DeezerClient.playlist` (dont `public`), `.playlist_tracks` (ISRC, extrait, artiste principal) |
| Lien de playlist Deezer collé (site, app, ID seul) | `app/domain/deezer_link.py` → `playlist_id_from_link`, `is_short_link` ; lien de l'app : `DeezerClient.resolve_short_link` |
| Liste de morceaux filtrable (front) | `web/src/app/shared/track-browser/` (`mode="catalog"` ou `"explore"`, `[source]`) : utilisée par le Catalogue et l'Explorer |
| Faire télécharger un fichier par le navigateur | `web/src/app/core/file-download.service.ts` → `FileDownloadService.saveText` |
| Catalogue côté front | `web/src/app/core/api/catalog.service.ts` → `CatalogService` (`tracks`, `track`, `suggestions`, `flipMode`, `bridges`, `paths`, `placements`) |
| Liens d'un morceau avec une playlist (« ce qui rentre dans mon set ») | SQL `playlist_fit(user, playlist, tolerance)` (migration 008) ; `GET /tracks?fits=<playlist>&fits_only=true` → champ `fit_count` (`CatalogFilters.fits_playlist` / `fits_only`) ; case et badge dans `track-browser` |
| Où insérer un morceau dans ma playlist | `app/domain/placement.py` → `find_placements` ; `services/placement.py` → `PlacementFinder` ; route `GET /tracks/{id}/placements?playlist=` ; composant `web/src/app/shared/placement-finder/` |

Tenir ce tableau à jour quand on ajoute un élément réutilisable.

## Commandes

Tout tourne dans Docker. Sur la machine de dev (Chromebook / Crostini), **`DOCKER_BUILDKIT=0` est obligatoire**
(le Makefile l'exporte).

```bash
make up          # construit et démarre tout — front http://127.0.0.1:4200, API :8000/docs
make test        # tests back (pytest) + front (vitest)
make lint        # ruff check + ruff format --check (dont docstrings)
make logs | make down | make psql
make reset-db    # efface la base et rejoue les migrations
make analyze-pending  # met en file d'analyse les morceaux restés « pending » (sans doublon)
make analyze-beats    # réanalyse les morceaux analysés sans leurs temps (migration 011)
make build-front      # build de production du front (vérifie les budgets, dont 4 ko de style par composant)
```

CI : `.github/workflows/ci.yml` (push sur `dev` / `main`, pull requests) démarre `db redis api web` (sans le
worker : Essentia inutile aux tests) puis `make lint`, `test-back`, `test-front`, `build-front`, avec
`EXEC_FLAGS="-T -e REQUIRE_SERVICES=1"`. Pour rejouer en local : `make test-back EXEC_FLAGS="-T -e REQUIRE_SERVICES=1"`.

Un test backend seul : `docker compose exec api pytest -q tests/test_api.py::test_suggestions`

Outillage Claude Code (`.claude/`, versionné) :
- `settings.json` : `make lint` / `test*` / `build-front` et `git status|diff|log` autorisés sans demande.
- Hooks (`.claude/hooks/`, Python sans dépendance) : `guard_migrations.py` refuse de modifier une migration
  existante (outils d'édition et `sed -i`, `>`, `mv`, `rm`… dans le shell) ; `guard_git.py` refuse push forcé,
  `reset --hard`, `rebase`, `checkout -- / .`, `restore`, `clean -f`, suppression de branche ou de stash,
  `--amend` (l'autrice lance elle-même ces commandes, préfixe `!`) ; `format_file.py` formate le fichier modifié
  (ruff dans `api`, Prettier dans `web`), sans effet si les conteneurs sont arrêtés. Commit et push simples ne sont
  pas bloqués : la règle n° 1 reste une consigne. Un message de commit qui cite une commande interdite est refusé.
- Skills (`.claude/skills/`, adaptées de `mattpocock/skills`, MIT, traduites, ajustées à ce fichier ; recopiées et
  relues, **pas le plugin** qui se met à jour seul) : `tdd`, `diagnosing-bugs`, `/grill-me`, `/handoff`.
  Écartées (29/11/2026) : celles qui commitent (`implement`, `prototype`), font branches / PR / push
  (`implement-spec`, `wayfinder`), écrivent dans un gestionnaire de tickets (`to-spec`, `to-tickets`, `triage`),
  doublonnent `/code-review` ou les tableaux de décisions de ce fichier (`domain-modeling`, `grill-with-docs`).

## Structure

```
backend/app/
  api/        routes FastAPI : validation entrée/sortie, rien d'autre
  services/   cas d'usage (importer, suggérer, exporter) — orchestrent domaine + adaptateurs
  domain/     logique pure, sans I/O ni FastAPI
  adapters/   PostgreSQL (dépôts), Redis (arq), Spotify, Deezer
  worker/     tâches longues (analyse audio), lancées par arq
web/src/
  styles/     _tokens.scss, _mixins.scss
  app/core/   services transverses (clients API)
  app/features/ une page = un dossier
db/migrations/ SQL numéroté : 001_init.sql, 002_….sql
spikes/       tests de faisabilité — historique, pas maintenus
```

**Règle de dépendance** : `api → services → domain ← adapters`. Le domaine n'importe jamais un adaptateur.

## Choix techniques et alternatives écartées

Ne pas reproposer ces alternatives sans élément nouveau.

| Choix | Pourquoi | Écarté |
|---|---|---|
| **Python / FastAPI** pour le back | Tout l'écosystème audio est en Python (Essentia, librosa, pyrekordbox) ; un seul langage serveur | Quarkus/Java (maîtrisé, mais imposerait un 2e langage pour l'analyse) |
| **Angular** | Choix d'apprentissage de l'autrice ; structure imposée | React |
| **PostgreSQL** (+ pgvector en V3) | Relationnel + fonctions SQL + vecteurs dans une seule base | Base graphe, base vectorielle séparée |
| **Redis + arq** | Analyses longues hors requête HTTP ; simple | Celery (plus lourd) |
| **Spotify** fournisseur principal | Usage réel de l'autrice ; ses playlists apparaissent dans rekordbox | Passer à Deezer (possible plus tard grâce à `MusicProvider` + ISRC) |
| **Deezer** en coulisses | Extraits de 30 s et recherche par ISRC, sans compte utilisateur | — |
| **Essentia** (profil `edma`) | Meilleur résultat mesuré, couverture 100 % via Deezer | ReccoBeats (59 % de couverture, tonalité 3/9) |
| **LLM** (hors V2) | Uniquement pour **traduire une demande en filtres** ; le moteur choisit les morceaux | Laisser le LLM choisir les morceaux (enchaînements faux) |
| **Calcul des suggestions à la volée** en SQL | Suffisant à l'échelle actuelle | Pré-calculer toutes les paires |
| **Sessions** : jeton opaque dans un cookie `HttpOnly`, empreinte en base ; plusieurs façons de se connecter (Spotify, mot de passe, lien magique, démo) ouvrent la même session | Un seul back et une seule base ; déconnexion immédiate (01/11/2026, confirmé le 29/11/2026) | JWT (révocation impossible sans revenir à une session ; écarté à nouveau le 29/11/2026). Mot de passe : écarté le 01/11/2026, **retenu le 29/11/2026** (élément nouveau : d'autres personnes, sans Spotify) |

## Modèle de données (décisions à respecter)

- **Nos propres UUID** partout. Les ID Spotify/Deezer vont dans `track_external_id`. L'**ISRC** est la clé
  de correspondance entre plateformes.
- **Les playlists vivent dans notre base** ; Spotify n'est qu'une destination d'export (`playlist_export`).
- **Comptes utilisateurs à nous** ; les services musicaux sont *associés* (`music_account`), jetons chiffrés.
- **BPM / tonalité : une ligne par source dans `track_analysis`, jamais écrasée.** La valeur affichée est
  calculée à la lecture par `effective_features(user)` avec la priorité :
  correction perso > rekordbox perso (inutilisé : import rekordbox retiré) > correction admin (globale) > Essentia.
- Tonalité stockée en Camelot (`camelot_num` 1–12 + `camelot_letter` A=mineur / B=majeur).
- **Règle d'enchaînement** (fonction SQL `transition`, seul endroit où elle est écrite) et score de tonalité :
  même tonalité 1.00, ±1 cran 0.90, relative (même numéro, autre lettre) 0.85, **diagonale** (±1 cran et autre
  lettre, acceptée le 16/10/2026 : une seule note change) 0.75, ±2 crans 0.50 ; tout le reste est refusé.
  Le score complet (60 % tonalité pondérée par la confiance, 40 % tempo) n'est écrit que dans `transition_score`.

Migrations : le dossier est monté dans `/docker-entrypoint-initdb.d`, donc **exécuté seulement sur un volume
vide**. Nouveau fichier numéroté. Pour ne pas effacer les données de dev (`make reset-db` efface tout) : écrire la
migration **idempotente** (`CREATE OR REPLACE`, `IF NOT EXISTS`) et l'appliquer avec
`docker compose exec -T db psql -U dj -d dj -f /docker-entrypoint-initdb.d/00X_….sql`. Une fonction SQL
réécrite se vérifie avant/après dans une transaction `REPEATABLE READ` (résultats identiques, sinon `ROLLBACK`).

## Pièges connus

- **psycopg + fonctions SQL** : caster les paramètres (`%(x)s::uuid`, `::numeric`, `::integer`), sinon
  PostgreSQL ne trouve pas la fonction.
- **Toute nouvelle écriture des morceaux d'une playlist** passe par `PlaylistEditor` et appelle
  `PlaylistRepository.save_undo` sous le verrou, avant d'écrire : sinon « Annuler » remet un état plus ancien et
  défait deux modifications d'un coup, sans prévenir.
- **Choisir des morceaux à retirer** : retirer un bout de set ne coûte qu'un enchaînement, un algorithme glouton
  retire alors toujours l'ouverture et la fin (vu le 18/10/2026) → les bouts sont protégés. Un enchaînement
  inconnu (morceau non analysé) compte comme un enchaînement moyen, pas 0 : sinon les morceaux pas encore
  analysés partent toujours en premier.
- **`key_confidence` est un `real`** : une fonction SQL qui le reçoit le prend en `double precision` (un paramètre
  `numeric` n'est pas trouvé, et convertir en `numeric` changerait le calcul du score).
- **Spotify, mode développement (règles de février 2026)** : Premium requis pour le propriétaire de l'app,
  5 utilisateurs max. `POST /me/playlists` et `/playlists/{id}/items` (plus `/tracks`) ; dans les réponses,
  `tracks` → `items` et `track` → `item`. Plus de `GET /tracks?ids=` groupé ; recherche limitée à 10 résultats.
  Pas de `audio-features`, `new-releases`, `popularity`. L'ISRC (`external_ids`) est disponible.
  Redirect URI : `127.0.0.1`, pas `localhost`. Gérer les HTTP 429 (`Retry-After`).
  Écriture (vérifié le 16/10/2026) : `POST /me/playlists` (`public: false` → droit `playlist-modify-private`,
  le seul demandé), `POST /playlists/{id}/items` et `PUT /playlists/{id}/items` (remplace tout) : **100 morceaux
  max par requête**. « Supprimer » une playlist dans Spotify = ne plus la suivre : elle reste modifiable par l'API
  mais invisible ; avant de réexporter, vérifier qu'elle est encore dans `GET /me/playlists`.
  Recherche par ISRC (vérifié le 18/10/2026) : `GET /search?q=isrc:<ISRC>&type=track` marche, 75/75 morceaux
  de l'Explorer retrouvés, environ 0,26 s chacun ; plusieurs résultats possibles (single, album) au même ISRC.
- **Essentia** : aucune version pour Linux ARM → le worker doit tourner en x86_64.
- « address already in use » au `make up` : changer `DB_PORT`, `REDIS_PORT`, `API_PORT` ou `WEB_PORT` dans `.env`
  (sur la machine de dev, `DB_PORT=5433`). Entre conteneurs, les ports internes ne changent pas.
- Ruff ne vérifie pas les docstrings dans un module dont le nom commence par `_`.
- **`pyproject.toml` n'est pas monté** dans le conteneur (seuls `app/` et `tests/` le sont) : après l'avoir
  modifié, `make up` pour reconstruire. `pip install .` laisse aussi une copie figée du code dans `build/lib`,
  exclue de ruff (`extend-exclude`).
- **Front sur `http://127.0.0.1:4200`, jamais `localhost`** : la redirect URI Spotify et le cookie de session en
  dépendent. L'OAuth passe par le proxy Angular (`/api/auth/spotify/callback`) pour que front et API partagent
  la même origine.
- **Artistes dédoublonnés par nom** (`lower(name)`) : deux homonymes sont fusionnés (on ne stocke pas l'ID
  Spotify des artistes).
- **Prettier** : ne pas le lancer sur tout `web/src`, il reformate des fichiers existants. Le cibler sur les
  fichiers modifiés.
- Changer `TOKEN_ENCRYPTION_KEY` rend les jetons stockés illisibles : il faut se reconnecter à Spotify.
- Le worker exécute peu de tâches en parallèle (`max_jobs = 2`) : Essentia est gourmand en CPU.
- **Worker et code monté** : l'image installe `app` dans `site-packages` (`pip install .`). Le worker tourne
  avec `PYTHONPATH=/app` (code monté prioritaire) et `watchfiles` (relance le processus). Ne pas revenir à
  `arq --watch` : il redémarre sans réimporter le code, les modifications ne sont jamais prises en compte.
- **arq dédoublonne aussi sur le résultat gardé** : avec un `_job_id` fixe, une tâche terminée bloque une
  nouvelle mise en file tant que son résultat existe. D'où `keep_result = 0` ; le statut est dans
  `track.analysis_status`.
- **Machine en veille plus d'un jour** : arq fait expirer les tâches en file depuis plus d'un jour, et la tâche en
  cours est coupée au réveil (durée comptée en heures). Relancer `make analyze-pending` ou `make analyze-beats` (vu le
  29/10/2026 pendant la réanalyse des temps). Au réveil, le cron de l'Explorer peut aussi tourner plusieurs fois.
- **Les tests utilisent la base Redis 15** (forcée dans `tests/conftest.py`) : le worker de dev, sur la
  base 0, n'exécute pas leurs tâches.
- **Écart de BPM : `bpm_diff` (absolu, sert au score) ≠ `bpm_change` (signé en %, sert à l'affichage)**. Un
  enchaînement refusé garde `key_distance` et `tempo_ok` / `same_mode` pour expliquer pourquoi.
- **Extraits Deezer** : URL signée valable **15 min** (`hdnea=exp=…`, vérifié le 17/10/2026) → redemandée à
  l'écoute, gardée seulement en mémoire de la page (jusqu'à 2 min avant l'expiration). Le CDN répond
  `Access-Control-Allow-Origin: *` et accepte les `Range`. Le **navigateur** garde le MP3 dans son propre cache
  (`max-age` ≈ 140 jours) : hors de notre serveur, la règle n°5 reste respectée. Fondu par le volume de deux
  `<audio>` : coupure sèche sur iOS (volume non réglable par le code) ; Safari peut refuser `play()` après une
  requête (non testé).
- **Dans un test, `expect((a, b))` ne vérifie que `b`** (opérateur virgule) : comparer un tableau,
  `expect([a, b]).toEqual([…])`.
- **Enchaînement calé : Web Audio seulement** (spike 03) : le lecteur `<audio>` annonce une position fausse d'environ
  160 ms quand on change sa vitesse. La vitesse de B vient du **BPM Essentia de la ligne** (`beat_grid.bpm`), pas des
  écarts entre temps : irréguliers en début d'extrait et arrondis à environ 12 ms. Une dizaine de morceaux ont un
  temps tous les demi-temps (`gridMatchesBpm` les écarte : fondu simple).
- **Spotify refuse les playlists des autres** (vérifié le 17/10/2026) : ses playlists éditoriales (Top 50…)
  répondent 404, une playlist publique d'un autre utilisateur 403. Découverte = **Deezer**
  (`GET /playlist/{id}/tracks` : ISRC, extrait, mais **artiste principal seulement**, sans les « feat. »).
- **Liens Deezer partagés par l'app** (vérifié le 18/10/2026 sur de vrais liens) : `https://link.deezer.com/s/<code>`
  répond **301** vers `link.deezer.com/?dest=<URL du site encodée>&…` → une seule requête, sans suivre la suite.
  Lien mort ou expiré : 302 vers `www.deezer.com/deezer-links-404`. L'ancien format `deezer.page.link` est mort
  (404). Playlist privée : refusée si `public` est faux, **non testé** (pas de compte Deezer). Le créateur d'une
  playlist d'utilisateur peut s'appeler « Anonymous ».
- **Synchronisations de l'Explorer en série** (`ExploreRepository.lock_sync`) : deux tops qui partagent des morceaux,
  recopiés en parallèle, donnaient un `DeadlockDetected`. Elles passent **devant** les analyses dans la file
  (`TaskQueue.enqueue_explore_sync` : heure prévue 6 h dans le passé ; jamais un jour ou plus, Redis refuse).
- **Progression d'analyse = morceaux `pending`**, pas « non `done` » : un morceau sans extrait ne sera jamais analysé.
- **Un morceau créé par un service est `not_requested`** (sans analyse, caché du catalogue hors vue de sa source) :
  tout nouveau chemin qui en fait « un morceau à moi » doit appeler `AnalysisRequester.request` après le commit.
  La migration 012 a effacé l'analyse Essentia des morceaux qui ne venaient que des tops (163, le 01/11/2026).
- **Formulaire avec nos propres messages d'erreur** : ajouter `novalidate`, sinon un `<input type="number" max>`
  bloque l'envoi (validation native du navigateur) avant notre contrôle.
- **Fixtures `client` et `logged_in_client` = le même objet** (la seconde ajoute le cookie à la première) : pour
  tester un 401, écrire un test séparé qui ne demande que `client`.
- **Les tests PostgreSQL tournent sur la base de dev** (choix assumé), qui contient de vrais morceaux
  analysés : un test ne vérifie que **ses propres lignes** (filtre sur ses ID ou son `test_prefix`), jamais
  « le résultat entier ». En CI, la base est **vide** (migrations seulement) : vérifié le 29/11/2026, tous passent.
- **Tests d'intégration ignorés en silence** si PostgreSQL ou Redis ne répondent pas (`requires_services`) :
  avec `REQUIRE_SERVICES=1` (CI), `conftest.py` échoue au lieu d'ignorer.
- **Pas de navigateur sur la machine de dev** (ni Chrome headless, ni Claude in Chrome) : pour regarder un
  graphique, rendre le SVG du composant en image avec `@resvg/resvg-js` installé dans le dossier temporaire
  (jamais dans le projet), le SVG étant extrait par un test temporaire supprimé ensuite.
- **Tous les ports sont publiés sur `127.0.0.1` seulement** (Postgres et Redis : mots de passe de dev, Redis sans
  authentification ; front : son proxy relaie `/api`, l'ouvrir ouvrirait toute l'API). Docker écrit ses propres
  règles iptables et **contourne ufw** : seule l'adresse dans `ports:` protège. Le `--host 0.0.0.0` d'uvicorn et
  de `ng serve` concerne l'intérieur du conteneur : il est nécessaire, ne pas le changer.

## Mise en ligne (pas encore faite : à revoir le jour d'un déploiement)

Hébergeur et reverse proxy pas encore choisis. Déjà en place : `ENVIRONMENT=production` refuse de démarrer
avec un réglage de dev (cookie non `Secure`, clé de chiffrement vide, redirect URI en HTTP, mot de passe de dev
de la base) et masque `/docs`.

Reste à faire au déploiement : vrais mots de passe Postgres et Redis, conteneurs non-root, pas de `--reload`
ni de `watchfiles`, aucun port de base ou de Redis publié, reverse proxy HTTPS qui sert le front et `/api` sur
la même origine, avec rate limiting sur `/auth/spotify/login` (sans session, il écrit une clé Redis à chaque
appel) et en-têtes de sécurité (CSP, HSTS ; la CSP doit autoriser `media-src` et `connect-src https://cdnt-preview.dzcdn.net` pour les
extraits : le fondu les lit en `<audio>`, l'enchaînement calé les télécharge par `fetch`), sauvegardes PostgreSQL, worker sur x86_64.

Ajouté le 12/12/2026 (revue de sécurité, de coût et juridique ; rien n'est codé) :
- **Coût plafonné** : hébergeur à prix fixe, ou plafond qui coupe vraiment le service (une alerte de budget n'arrête
  rien).
- **Limites d'appels** par adresse IP et par utilisateur, pas seulement sur la connexion Spotify : aucune n'existe
  aujourd'hui. En priorité les routes coûteuses : chemin entre deux morceaux (jusqu'à 1,8 s), import, analyse.
- **Quota par personne**, à l'ouverture des comptes : sources Deezer ajoutées (jusqu'à 2 000 titres chacune, nombre
  illimité aujourd'hui) et analyses demandées.
- **Pages légales** : confidentialité (dont cookies de connexion, et Deezer qui reçoit l'adresse IP à l'écoute),
  conditions d'utilisation, identité de l'éditeur. À faire relire : ce fichier n'est pas un avis juridique.
- **Suppression de compte** et de ses données : n'existe pas encore.
- **À vérifier avant de choisir l'hébergeur** : conditions de Deezer et de Spotify (surtout l'analyse des extraits,
  fonction centrale) et licence d'Essentia.

## Analyse audio (résultats des spikes, voir spikes/README.md)

- Source : **extrait Deezer de 30 s, retrouvé par ISRC** (`GET api.deezer.com/track/isrc:<ISRC>`).
- Essentia : `RhythmExtractor2013(method="multifeature")` pour le BPM, `KeyExtractor(profileType="edma")` pour
  la tonalité.
- Erreur typique : **tonique juste, majeur/mineur inversé** → `CamelotKey.parallel()` et bouton
  « inverser majeur/mineur » dans l'interface.
- Beatport/Mixgraph ne sont pas une vérité terrain ; Hooktheory (transcriptions humaines) est la meilleure référence.

## Feuille de route

Fait : spikes, schéma, squelette (Compose, API, worker, front, CI), règles de code, OAuth Spotify + import des
playlists, worker d'analyse (Deezer + Essentia), catalogue filtrable (page `/catalog`), bouton
« inverser majeur/mineur », page d'accueil, page Suggestions (`/suggestions/:trackId`, enchaînement au clic), playlists (lecture avec
la qualité des enchaînements, playlist en cours + « + Ajouter », glisser-déposer `@angular/cdk`), export vers
Spotify (playlist privée, réexport = mise à jour), export TXT (détaillé ou tracklist),
favoris (★, filtre, comptent dans « mes morceaux » ; pas d'import des titres likés Spotify).
Corrections manuelles (BPM avec ×2 / ÷2, tonalité, annuler ma correction).

**V1 terminée** (17/10/2026). Vérifié en réel : export Spotify, mise à jour au réexport, visible dans rekordbox.

V2, dans l'ordre (une étape à la fois, plan validé avant de coder) :
1. ~~**Écouter les extraits**~~ : fait (17/10/2026). Le navigateur lit directement l'URL Deezer ; le serveur ne
   télécharge, ne stocke ni ne relaie l'audio.
2. ~~**Noter les transitions**~~ : fait (17/10/2026). 1 à 5 et commentaire facultatif, sens A → B, table
   `transition_rating` telle quelle, depuis une playlist et les suggestions ; boutons en chiffres (les étoiles ★
   sont les favoris) ; compteur sur la page Playlists ; rendu à soigner plus tard. Le score n'est pas modifié tant
   qu'il n'y a pas quelques dizaines de notes. Pas de photo de l'enchaînement au moment de la note : l'analyse
   recalculera les composantes avec `transition` et les valeurs actuelles (corrigées).
3. ~~**Énergie**~~ : **abandonnée le 29/11/2026**. Spike 05 (`spikes/README.md`) : aucune mesure de l'extrait de
   30 s ne prédit ma note (composite fixé d'avance rho 0,07, BPM seul 0,30) ; la piste « note personnelle » est
   écartée aussi. Ne pas reproposer sans élément nouveau (par exemple une source d'énergie fiable).
4. **Filtre « BPM suspects » : mis de côté (17/10/2026)**, à reprendre plus tard. Mesuré sur la bibliothèque :
   le BPM de Deezer ne sert pas de second avis (60 % absent, le reste d'accord avec Essentia) ; le critère « décalé
   de ses voisins de playlist » n'ajoute rien. Plan prêt : suspect si BPM < 90 ou > 155 et pas encore vérifié
   (environ 29 morceaux), badge « ½ ? » / « ×2 ? », bouton « Ce BPM est bon » (= correction à la même valeur).

5. **Explorer** (`/explore`, demandé le 17/10/2026) : tops et playlists éditoriales **Deezer** (Spotify les refuse),
   recopiés chaque jour dans le catalogue et analysés ; badge « Nouveau » et « Nouveaux pour moi seulement ».
   Livraison 1 (lire) : faite. Livraison 2 (ajouter / retirer une source par lien, visible par tous ; refus
   au-delà de 2 000 titres, pas d'autre limite) : faite le 18/10/2026, vérifiée dans le navigateur avec un lien
   du site. Livraison 3 (export Spotify des morceaux venus de Deezer, identifiant retrouvé par ISRC à l'export) :
   faite le 18/10/2026 ; vrai export vérifié (29/11/2026). Un morceau introuvable est recherché à chaque export.
   Analyse sur demande (01/11/2026) : case « Analyser automatiquement » par source ; Top France et Top Worldwide
   seulement consultables (titres, extrait), bouton « Analyser » pour les faire entrer au catalogue. Rendu dans le
   navigateur vérifié (29/11/2026).

Prochaines idées (proposées le 18/10/2026, dans l'ordre conseillé ; une à la fois, plan validé avant de coder) :
1. ~~**Morceau pont**~~ : fait (18/10/2026). Sur un enchaînement refusé A → B d'une playlist, « Trouver un pont »
   propose les morceaux C tels que A → C et C → B passent, puis « Insérer ici ». Mesuré : 36 ms pour 5 recherches
   sur tout le catalogue ; vérifié dans le navigateur.
2. ~~**Chemin entre deux morceaux**~~ : fait (18/10/2026). Quand aucun pont n'existe, « Chercher un chemin »
   propose jusqu'à 3 chemins de 2 à 4 morceaux (le plus court, puis le meilleur maillon faible), insérés d'un coup.
   Coût : 0,35 s dans mes morceaux, 1,8 s dans tout le catalogue (906 morceaux, 88 160 enchaînements), en
   carré du nombre de morceaux : à surveiller. Préférence « BPM toujours dans le même sens » écartée pour
   l'instant. Vérifié dans le navigateur.
3. ~~**Réordonner une playlist**~~ : fait (18/10/2026). « Proposer un ordre » (ouverture comprise) : le moins
   d'enchaînements refusés, puis la meilleure somme des scores ; aperçu, puis « Appliquer ». Heuristique limitée à
   5 passes (399 morceaux : 1,7 s, 330 → 3 refus ; 30 passes = 7,2 s pour le même résultat). Limite : sans
   énergie, ne sait pas construire une montée. Parcours vérifié dans le navigateur (29/11/2026).
4. **Courbe de la playlist** : 4a ~~courbe du BPM~~ faite et vérifiée dans le navigateur (18/10/2026) : BPM
   morceau par morceau, enchaînements colorés (bleu / rouge + ⚠, couleurs passées au validateur dataviz), la
   liste en dessous sert de tableau équivalent. 4b ~~roue de Camelot~~ faite (18/10/2026), redessinée après un
   premier rendu « pâteux » : petits points, noms à côté, un trait par paire sans flèche, arcs sur un même anneau.
   4c ~~réordonner en glissant les points de la courbe~~ : fait (03/11/2026), rendu vérifié dans le navigateur (29/11/2026). Désactivé au-delà de 100 morceaux.
5. ~~**Ce qui rentre dans mon set**~~ (idée de départ : « compatibles avec mes favoris ») : fait et vérifié dans le
   navigateur (18/10/2026). Référence = **playlist en cours** : mesuré, 2 favoris seulement (58 morceaux sur 531)
   et « mes morceaux » laisse tout passer (513 sur 513), alors qu'une playlist de 22 trie la moitié (251 sur 522).
   Livraison 1 : case « S'enchaîne avec ma playlist en cours » et badge « ↔ N morceaux » (pas une place !) dans
   l'Explorer et le catalogue (66 ms par page, 111 ms filtré). Livraison 2 : « Où le placer ? » (réparation d'un ⚠,
   puis les deux côtés, puis un seul ; « Insérer ici » à la bonne position ; 18 à 39 ms). À faire plus tard
   (niveau 3) : trier l'Explorer par meilleure place possible dans mon set.

Idées suivantes (retenues le 18/10/2026, dans l'ordre ; une à la fois, plan validé avant de coder) :
1. ~~**Durée du set et « couper pour tenir le créneau »**~~ : fait (18/10/2026). Créneau et part jouée (50 à
   100 %) enregistrés avec la playlist ; heure de passage de chaque morceau ; « Proposer quoi retirer » (d'abord ce
   qui répare un ⚠, puis ce qui casse le moins, le plus long à égalité ; jamais l'ouverture ni le dernier
   morceau), puis « Retirer ces morceaux » (tout ou rien). Peut retirer un morceau de plus que nécessaire (choix
   par dégâts, pas par durée). Rendu vérifié dans le navigateur (29/11/2026).
2. ~~**Carte de ma bibliothèque**~~ : fait (18/10/2026), page `/library`. Roue en carte de chaleur (5 paliers de
   bleu) et histogramme des BPM (tranches de 2) ; chaque case ou tranche ouvre le catalogue filtré (tous les
   morceaux). Mesuré : les 24 tonalités sont présentes (3 à 45 morceaux) → la carte montre surtout les tonalités
   pauvres (les majeures). BPM pris tels quels (½ / ×2 non ramenés) : plages vides signalées entre 90 et 160 seulement.
3. ~~**Annuler la dernière modification d'une playlist**~~ : fait (26/10/2026). Tout ce qui touche aux morceaux
   (ajout, pont, chemin, « Insérer ici », ordre proposé, glisser-déposer, retraits), pas les réglages. Un seul
   niveau, gardé côté serveur (survit au rechargement) ; annuler une seconde fois rétablit. Ne touche pas Spotify :
   réexporter après. Rendu vérifié dans le navigateur (29/11/2026).

Idée suivante (proposée le 26/10/2026, inspirée du « Mix » de Spotify ; plan validé avant de coder) :
~~**Enchaînement calé sur le tempo**~~ à l'écoute : fait (01/11/2026), rendu vérifié dans le navigateur (29/11/2026).
Temps gardés (migration 011, `make analyze-beats` : 1 242 morceaux en une vingtaine de minutes), « Écouter
l'enchaînement » calé en Web Audio jusqu'à 2 % d'écart, sinon le fondu d'avant. Spike 03 fait (26/10/2026, `spikes/README.md`) : tonalité mieux jugée avec la version calée sur
6 paires sur 6, temps ensemble 5 sur 6. **En Web Audio seulement** (le lecteur `<audio>` annonce une position fausse
d'environ 160 ms) ; vitesse façon vinyle (la hauteur bouge), donc **calé seulement si l'écart de tempo ≤ 2 %**,
sinon le fondu actuel. Ensuite, peut-être : styles de transition (fondu, filtre), puis l'écoute du set
entier en continu. Limites : extraits de 30 s pris au milieu (ce n'est pas le vrai mix), coupure
sèche sur iOS, rien ne part vers Spotify ni rekordbox (le vrai mix se fait dans rekordbox). Hors sujet : régler et
enregistrer des courbes d'égaliseur par transition.

À faire (ajouté le 29/11/2026, ordre et plan à valider avant de coder) :
- **Vrai front, vraie identité visuelle** : piste X choisie sur les maquettes (pas de Figma). Fait le 11/12/2026 :
  polices, tokens, mixins, menu, nom « Mixin ». Vinyle, en-tête de la playlist, Catalogue et Accueil (salut, playlist en cours à
  reprendre, analyses en attente) faits le 11/12/2026. Boutons des lignes en taille compacte (`.small`, 32 px).
  À décider : menu « ⋯ » de la maquette (changement d'interface), tableau du Catalogue sur téléphone.
- **Système de compte à nous** (décidé le 29/11/2026 avec `/grill-me`) : pour que d'autres (amis DJ, recruteurs)
  utilisent l'appli sans Spotify ; Spotify devient un compte associé (import, export). **Codé juste avant la mise en
  ligne**, une étape à la fois, plan validé avant chacune :
  1. **Démo** : « Essayer la démo » crée une **copie par visiteur** d'un compte modèle (2 ou 3 playlists choisies
     par l'autrice, quelques notes) ; bouton « Réinitialiser » sur sa copie seulement ; copies inactives depuis
     7 jours supprimées ; export Spotify désactivé ; aucune analyse lancée.
  2. **Mot de passe + invitations** : inscription **sur invitation** (Essentia est lourd, robots) ; page admin
     (rôle `admin`), une invitation par personne, par e-mail, 7 jours, usage unique (cliquer prouve l'e-mail).
     Mot de passe ≥ 12 caractères, sans règles de composition, Argon2 (dépendance à demander) ; 5 essais ratés par
     e-mail en 15 min et une limite par IP, comptés dans Redis. Page « Mon compte » (le compte de l'autrice y
     reçoit e-mail et mot de passe).
  3. **Lien magique + mot de passe oublié** : même jeton à usage unique que l'invitation (empreinte en base,
     comme les sessions), 15 min, 3 envois par heure et par e-mail ; message identique que le compte existe ou non.
  4. **Associer Spotify** depuis « Mon compte » ; **jamais de fusion automatique par e-mail** (rien ne garantit
     que Spotify l'a vérifié) ; « Se connecter avec Spotify » = Spotify déjà associé, ou nouveau compte.
  E-mails : derrière une interface interchangeable ; en dev le lien est écrit dans les logs de l'API (testable en
  local) ; en production c'est interdit (règle n° 4) et l'API refuse de démarrer sans vrai service, choisi avec
  l'hébergeur. Écartés pour l'instant : passkeys (a priori impossibles sur `127.0.0.1`, non vérifié), « Se
  connecter avec Google » (remplace une dépendance par une autre), JWT.
- **Explorer et recherche** (demandé le 29/11/2026, plus tard) : améliorer l'Explorer ; chercher un morceau un par
  un, hors playlist ; voir les morceaux déjà analysés par les autres utilisateurs. Devient nécessaire avec les
  comptes : un nouvel utilisateur arrive sans morceaux, l'Explorer est son seul point de départ.
- **Tidal** : lecture de la spécification OpenAPI faite le 29/11/2026 (`tidal-music.github.io/tidal-api-reference/
  tidal-api-oas.json`, v1.10.277 ; le portail développeur, rendu en JavaScript, est illisible sans navigateur).
  API `openapi.tidal.com/v2`, JSON:API ; OAuth client credentials (catalogue) ou code + PKCE (utilisateur).
  Ouvert aux tiers (`THIRD_PARTY`) : `GET /tracks?filter[isrc]=` (20 ISRC max par appel), recherche, lire mes
  playlists et celles des autres (`GET /playlists/{id}` sans utilisateur), créer, ajouter (**50 morceaux max
  par appel**), déplacer, retirer (`playlists.write`) ; favoris (`userCollectionTracks`). **Chaque morceau a
  `bpm`, `key` (C … B, `UNKNOWN`) et `keyScale` (`MAJOR`, `MINOR`, mais aussi `DORIAN`… à traiter comme
  inconnu), `popularity`** : un second avis possible sur Essentia, ce que ni Spotify ni Deezer ne donnent.
  Audio : `GET /trackManifests/{id}` (HLS / DASH, `PREVIEW` sans abonnement, champ `drmData`) : extraits
  probables mais peut-être chiffrés, droit de les analyser inconnu. **Mesuré le 29/11/2026** (spike 04,
  `spikes/README.md`) : 99 % de mes morceaux retrouvés par ISRC, mais **`bpm`, `key`, `keyScale` absents de toutes
  les réponses** avec un jeton de catalogue (champs masqués : niveau d'accès supérieur ou jeton utilisateur, non
  dit). Pas de second avis en l'état. Pas vérifié : jeton utilisateur, conditions d'utilisation, playlist Tidal
  visible dans rekordbox (seul indice : logo Tidal sur la page de rekordbox mobile).
- ~~**Outillage Claude Code**~~ : fait le 29/11/2026 (hooks, réglages, 4 skills de Matt Pocock adaptées ; voir
  « Commandes »). Une skill est du texte exécuté comme consigne : toujours la lire avant d'en importer une autre.
- **CI/CD** : ~~CI~~ écrite le 29/11/2026 (voir « Commandes »), simulée en local sur une base vide, verte au
  premier passage sur GitHub. Reste le déploiement continu, qui dépend de l'hébergeur (pas encore choisi,
  voir « Mise en ligne »).
- **Prettier et lint du front en CI** (plus tard) : ni l'un ni l'autre n'est configuré. Prettier reformate des
  fichiers existants : un commit de reformatage seul d'abord, puis `prettier --check` en CI. Lint TypeScript
  (ESLint / `angular-eslint`) = nouvelle dépendance, à demander.

Plus tard (autre version, ne pas anticiper) : **reconnaissance en direct**, façon Shazam : écouter la musique
jouée (micro) et proposer les morceaux qui s'enchaînent. Deux pistes à départager : identifier le morceau
(empreinte audio : service externe payant, ou base d'empreintes à nous) ou mesurer seulement BPM et tonalité
en direct. Règle n° 5 : le son du micro est analysé puis jeté, jamais stocké.

Écartée (26/10/2026) : compteur sur l'accueil « N nouveaux morceaux rentrent dans ton set en cours » (« nouveau »
= pas à moi : le chiffre aurait peu bougé ; l'Explorer filtré fait déjà le travail).

Écartées (18/10/2026) : points de mix intro / outro (impossible avec 30 s d'extrait) ; « mode cabine » (le mix se
fait dans rekordbox). À décider : journal « déjà joué », version extended (recherche Spotify limitée à 10
résultats), « energy boost » +7 (changerait la règle d'enchaînement), corrections globales (admin).

Retirés (16/10/2026) : **import XML rekordbox** (l'autrice utilise rekordbox seulement comme destination, via
Spotify) et donc **export M3U** (sans import rekordbox, aucun chemin de fichier audio : un M3U serait vide).
La source `rekordbox` reste dans le schéma et dans la priorité de `effective_features`, inutilisée : ne pas la
retirer (migration sans bénéfice).

Hors V2 (ne pas anticiper) : partage/commentaires, embeddings (pgvector) et recherche par texte,
génération de playlist par LLM.
