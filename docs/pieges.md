# Pièges connus

> À lire par section, avant de toucher à la zone concernée. Nouveau piège : l'ajouter ici, dans sa section, avec la date.

## Base de données et SQL

- **psycopg + fonctions SQL** : caster les paramètres (`%(x)s::uuid`, `::numeric`, `::integer`), sinon
  PostgreSQL ne trouve pas la fonction.
- **`key_confidence` est un `real`** : une fonction SQL qui le reçoit le prend en `double precision` (un paramètre
  `numeric` n'est pas trouvé, et convertir en `numeric` changerait le calcul du score).
- **Artistes dédoublonnés par nom** (`lower(name)`) : deux homonymes sont fusionnés (on ne stocke pas l'ID
  Spotify des artistes).
- **Écart de BPM : `bpm_diff` (absolu, sert au score) ≠ `bpm_change` (signé en %, sert à l'affichage)**. Un
  enchaînement refusé garde `key_distance` et `tempo_ok` / `same_mode` pour expliquer pourquoi.

## Playlists et enchaînements

- **Toute nouvelle écriture des morceaux d'une playlist** passe par `PlaylistEditor` et appelle
  `PlaylistRepository.save_undo` sous le verrou, avant d'écrire : sinon « Annuler » remet un état plus ancien et
  défait deux modifications d'un coup, sans prévenir.
- **Choisir des morceaux à retirer** : retirer un bout de set ne coûte qu'un enchaînement, un algorithme glouton
  retire alors toujours l'ouverture et la fin (vu le 18/10/2026) → les bouts sont protégés. Un enchaînement
  inconnu (morceau non analysé) compte comme un enchaînement moyen, pas 0 : sinon les morceaux pas encore
  analysés partent toujours en premier.

## Spotify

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
- **Spotify refuse les playlists des autres** (vérifié le 17/10/2026) : ses playlists éditoriales (Top 50…)
  répondent 404, une playlist publique d'un autre utilisateur 403. Découverte = **Deezer**
  (`GET /playlist/{id}/tracks` : ISRC, extrait, mais **artiste principal seulement**, sans les « feat. »).
- Changer `TOKEN_ENCRYPTION_KEY` rend les jetons stockés illisibles : il faut se reconnecter à Spotify.
- **Front sur `http://localhost:4200`, jamais `127.0.0.1`** (YouTube, voir plus bas ; `main.ts` y renvoie tout seul).
  Spotify, lui, n'accepte que `127.0.0.1` comme retour : l'API renvoie ce retour vers `APP_URL` (`forwarded=true`), où
  sont les cookies. L'OAuth passe par le proxy Angular (`/api/auth/spotify/callback`) : front et API ont la même origine.

## Écoute par YouTube

- **Règles de YouTube** (lues le 12/12/2026) : vidéo visible pendant toute l'écoute, 200 × 200 px au moins, **rien
  devant**. Tout élément fixé en bas de l'écran se cale sur `--video-height` ; ne pas cacher le cadre sans `stop()`.
- YouTube remplace l'élément qu'on lui donne par son iframe : le créer en JavaScript, jamais dans un gabarit Angular.
  En dev, un rechargement à chaud peut vider le cadre : recharger la page.
- Les annonces d'état de l'ancienne vidéo arrivent encore après un changement de morceau : `AudioPlayerService` les
  ignore par numéro de lecture (`session`).
- **YouTube refuse presque toute la musique à une page ouverte sur `127.0.0.1`** (mesuré le 13/12/2026 : 8 vidéos lues
  sur 56 ; depuis `localhost` et un vrai site, 10 sur 10). Beaucoup de refus d'un coup : vérifier d'abord l'adresse.
- Vidéo refusée hors de YouTube : codes 101 et 150 ; supprimée ou privée : 100. Invisible avant d'essayer de la lire.
  Une vidéo trouvée est alors remplacée par la suivante ; un lien collé, jamais. Après un refus, le même lecteur ne
  signale plus toujours les suivants : `AudioPlayerService` en crée un neuf.
- **Recherche : 100 par jour** (`search.list`, vérifié le 13/12/2026 dans la documentation de Google), remise à zéro
  à minuit, heure du Pacifique. Jamais de recherche en masse ni dans les tests ; chaque ▶ sans résultat en consomme une.
- **Une vidéo trouvée par la recherche se garde tant qu'elle marche, à condition d'être revérifiée** : après 30 jours,
  YouTube impose d'effacer ou de rafraîchir (règle III.E.4.d, lue le 13/12/2026). Le worker revérifie celles de plus de
  7 jours (`videos.list`, hors du quota de recherche) ; une vidéo morte laisse place à sa remplaçante, sinon elle est
  effacée. Sans vérification pendant 30 jours (pas de clé, ordinateur éteint), elle est effacée. Ne pas retirer ce délai.
- La clé part dans l'en-tête `X-Goog-Api-Key` : dans l'URL, httpx l'écrirait dans les logs. Après un changement de
  `.env`, `docker compose up -d api worker` (un simple redémarrage ne relit pas le fichier).
- **La recherche peut renvoyer une vidéo bloquée en France** malgré `regionCode=FR` (vu le 15/12/2026 : un clip
  bloqué dans presque tous les pays). `YouTubeSearch.playable` le voit (`contentDetails.regionRestriction`) ; le
  lecteur, lui, ne le découvre qu'en essayant de la lire.
- Pour un titre inconnu, YouTube renvoie des vidéos sans rapport : `rank_videos` exige les mots du titre. Elle ne
  regarde ni l'artiste ni la durée : « Extended Mix » peut donner la version courte.
- **Safari refuse le son à la première écoute** (reproduit le 27/12/2026 dans WebKit avec cette règle) : le lecteur se
  charge après le clic sur ▶, qui ne compte alors plus. YouTube l'annonce par `onAutoplayBlocked` : le morceau passe en
  pause, et un second clic sur ▶ ou sur la vidéo le lance ; les morceaux suivants partent seuls. Pour l'éviter : Safari,
  Réglages, Sites web, Lecture automatique, tout autoriser pour `localhost`.
- Un lecteur jamais prêt (bloqueur, connexion) est abandonné après 10 s ; le clic suivant en crée un neuf.
- **Non testé** : publicité avant un morceau, vrai téléphone.

## Deezer

- **Extraits Deezer** (analyse seulement, depuis le 13/12/2026) : URL signée valable **15 min** (`hdnea=exp=…`,
  vérifié le 17/10/2026) → téléchargée aussitôt par le worker, jamais enregistrée.
- **Liens Deezer partagés par l'app** (vérifié le 18/10/2026 sur de vrais liens) : `https://link.deezer.com/s/<code>`
  répond **301** vers `link.deezer.com/?dest=<URL du site encodée>&…` → une seule requête, sans suivre la suite.
  Lien mort ou expiré : 302 vers `www.deezer.com/deezer-links-404`. L'ancien format `deezer.page.link` est mort
  (404). Playlist privée : refusée si `public` est faux, **non testé** (pas de compte Deezer). Le créateur d'une
  playlist d'utilisateur peut s'appeler « Anonymous ».

## Analyse, worker et file de tâches

- **Essentia** : aucune version pour Linux ARM → le worker doit tourner en x86_64.
- Le worker exécute peu de tâches en parallèle (`max_jobs = 2`) : Essentia est gourmand en CPU.
- **Worker et code monté** : l'image installe `app` dans `site-packages` (`pip install .`). Le worker tourne
  avec `PYTHONPATH=/app` (code monté prioritaire) et `watchfiles` (relance le processus). Ne pas revenir à
  `arq --watch` : il redémarre sans réimporter le code, les modifications ne sont jamais prises en compte.
- **arq dédoublonne aussi sur le résultat gardé** : avec un `_job_id` fixe, une tâche terminée bloque une
  nouvelle mise en file tant que son résultat existe. D'où `keep_result = 0` ; le statut est dans
  `track.analysis_status`.
- **Machine en veille plus d'un jour** : arq fait expirer les tâches en file depuis plus d'un jour, et la tâche en
  cours est coupée au réveil (durée comptée en heures). Relancer `make analyze-pending` ou `make analyze-beats` (vu le
  29/10/2026 pendant la réanalyse des temps). Depuis le 12/12/2026, le worker remet seul en file les
  morceaux `pending`, à son démarrage et chaque heure : un conteneur Redis recréé vide la file (195 morceaux
  bloqués le 11/12/2026). Au réveil, le cron de l'Explorer peut aussi tourner plusieurs fois.
- **Progression d'analyse = morceaux `pending`**, pas « non `done` » : un morceau sans extrait ne sera jamais analysé.
- **Un morceau créé par un service est `not_requested`** (sans analyse, caché du catalogue hors vue de sa source) :
  tout nouveau chemin qui en fait « un morceau à moi » doit appeler `AnalysisRequester.request` après le commit.
  La migration 012 a effacé l'analyse Essentia des morceaux qui ne venaient que des tops (163, le 01/11/2026).
- **Synchronisations de l'Explorer en série** (`ExploreRepository.lock_sync`) : deux tops qui partagent des morceaux,
  recopiés en parallèle, donnaient un `DeadlockDetected`. Elles passent **devant** les analyses dans la file
  (`TaskQueue.enqueue_explore_sync` : heure prévue 6 h dans le passé ; jamais un jour ou plus, Redis refuse).

## Front

- **Formulaire avec nos propres messages d'erreur** : ajouter `novalidate`, sinon un `<input type="number" max>`
  bloque l'envoi (validation native du navigateur) avant notre contrôle.
- **Une `transition` ne joue pas à la création d'un élément** (vu le 12/12/2026) : Chrome la lançait par accident sur
  le disque d'un set (style calculé avant la première valeur de `--turn`), Safari non. Un mouvement voulu à
  l'arrivée s'écrit en `@keyframes` (mixin `turning-disc`, variable `--disc-arrival`). Vérifier aussi dans Safari.
- **Un `svg` arrondi par `border-radius` garde ses coins cliquables dans Safari, pas dans Chrome** (vu le 14/12/2026) :
  tourné, le carré du grand disque couvrait ▶ et « Reprendre mon set » sur l'accueil. Dessin qui tourne :
  `pointer-events: none`. Les tests vitest ne calculent pas la mise en page et ne peuvent pas le voir.

- **Site dans un sous-dossier** (GitHub Pages : `/mixin/`) : aucune adresse en dur qui commence par `/` hors de
  l'API. Polices en chemin relatif depuis `src/fonts/` (le build les copie), fichiers de `public/` lus en relatif
  (`demo/demo-data.json`), retour à l'accueil par `document.baseURI`. Les appels `/api/…` passent, eux, par le
  faux serveur de la démo avant d'atteindre le réseau. **Nouvelle page publique** : l'ajouter à `PAGES` dans
  `web/scripts/share-pages.mjs`, sinon elle s'affiche mais répond 404 (moteurs et aperçus de lien l'ignorent).
- **Démo** : seul « démo ouverte » survit à un rechargement (stockage de l'onglet) ; les modifications sont
  perdues, c'est voulu. Une route d'API ajoutée au front doit l'être aussi à `DemoServer` (sinon 404 en démo),
  ou son écran remplacé par `app-unavailable` (bouton) ou une route `limitedOnly` (page). Un nouvel écart de BPM
  dans `TOLERANCES` (front) doit l'être aussi dans `showcase_static.py`, puis `make showcase-static` (sinon 422).
  Une capture d'aperçu se reprend dans la vraie appli locale : la regarder avant de la commiter (elle est publique).

## Tests

- **Une erreur de test affiche les réglages** : pytest montre la valeur d'un `Settings` comparé. Tout secret de
  `config.py` se déclare `Field(..., repr=False)` (vu le 15/12/2026 : clés YouTube et de chiffrement affichées).
- `TestClient` suit les redirections : pour tester une route qui renvoie vers Spotify, `follow_redirects=False`,
  sinon on lit le 404 du faux Spotify.

- **Les tests utilisent la base Redis 15** (forcée dans `tests/conftest.py`) : le worker de dev, sur la
  base 0, n'exécute pas leurs tâches.
- **Les tests PostgreSQL ont leur propre base**, `dj_test`, recréée à chaque lancement avec toutes les migrations
  (`test_database` dans `tests/conftest.py`, depuis le 22/12/2026 ; avant, ils tournaient sur celle des vrais sets).
  Elle est partagée par tous les tests d'un lancement : un test ne vérifie toujours que **ses propres lignes**
  (ses ID ou son `test_prefix`). Deux lancements en même temps se gênent.
- **Une valeur ajoutée à un type** (`ALTER TYPE … ADD VALUE`, migration 012) ne sert pas dans la même transaction, et
  psycopg envoie un fichier d'un seul bloc : `conftest.py` exécute ces lignes à part, qui doivent tenir sur une ligne.
- **Tests d'intégration ignorés en silence** si PostgreSQL ou Redis ne répondent pas (`requires_services`) :
  avec `REQUIRE_SERVICES=1` (CI), `conftest.py` échoue au lieu d'ignorer.
- **Fixtures `client` et `logged_in_client` = le même objet** (la seconde ajoute le cookie à la première) : pour
  tester un 401, écrire un test séparé qui ne demande que `client`.
- **Dans un test, `expect((a, b))` ne vérifie que `b`** (opérateur virgule) : comparer un tableau,
  `expect([a, b]).toEqual([…])`.

## Docker et machine de développement

- **Tous les ports sont publiés sur `127.0.0.1` seulement** (Postgres et Redis : mots de passe de dev, Redis sans
  authentification ; front : son proxy relaie `/api`, l'ouvrir ouvrirait toute l'API). Docker écrit ses propres
  règles iptables et **contourne ufw** : seule l'adresse dans `ports:` protège. Le `--host 0.0.0.0` d'uvicorn et
  de `ng serve` concerne l'intérieur du conteneur : il est nécessaire, ne pas le changer.
- « address already in use » au `make up` : changer `DB_PORT`, `REDIS_PORT`, `API_PORT` ou `WEB_PORT` dans `.env`
  (sur la machine de dev, `DB_PORT=5433`). Entre conteneurs, les ports internes ne changent pas.
- **`pyproject.toml` n'est pas monté** dans le conteneur (seuls `app/` et `tests/` le sont) : après l'avoir
  modifié, `make up` pour reconstruire. `pip install .` laisse aussi une copie figée du code dans `build/lib`,
  exclue de ruff (`extend-exclude`).
- Ruff ne vérifie pas les docstrings dans un module dont le nom commence par `_`.
- **Sans navigateur** (Chromebook ; sur le Mac, le navigateur intégré de Claude suffit) : pour regarder un
  graphique, rendre le SVG du composant en image avec `@resvg/resvg-js` installé dans le dossier temporaire
  (jamais dans le projet), le SVG étant extrait par un test temporaire supprimé ensuite.
