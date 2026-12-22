# Feuille de route

> À lire avant de proposer ou de commencer une fonctionnalité : ce qui est fait, prévu, et **écarté** avec la raison.

Fait : spikes, schéma, squelette (Compose, API, worker, front, CI), règles de code, OAuth Spotify + import des
playlists, worker d'analyse (Deezer + Essentia), catalogue filtrable (page `/catalog`), bouton
« inverser majeur/mineur », page d'accueil, page Suggestions (`/suggestions/:trackId`, enchaînement au clic), playlists (lecture avec
la qualité des enchaînements, playlist en cours + « + Ajouter », glisser-déposer `@angular/cdk`), export vers
Spotify (playlist privée, réexport = mise à jour), export TXT (détaillé ou tracklist),
favoris (★, filtre, comptent dans « mes morceaux » ; pas d'import des titres likés Spotify).
Corrections manuelles (BPM avec ×2 / ÷2, tonalité, annuler ma correction).

**V1 terminée** (17/10/2026). Vérifié en réel : export Spotify, mise à jour au réexport.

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
~~**Enchaînement calé sur le tempo**~~ à l'écoute : fait le 01/11/2026, **retiré le 12/12/2026** à la demande de
l'autrice (bouton « Écouter l'enchaînement », calé ou en fondu : pas convaincant à l'usage). Ne pas reproposer. Les
temps mesurés (`track_analysis.beats`, `beat_grid`) sont gardés : ils peuvent servir à des animations au rythme.
Mesures de la spike 03 (calage en Web Audio, écart de tempo de 2 % au plus) : `spikes/README.md`. Les suites
imaginées (styles de transition, écoute du set entier en continu) tombent avec lui, sauf demande de l'autrice.

## Mise en ligne : vitrine d'abord, ouverture plus tard (décidé le 12/12/2026)

Pourquoi deux temps : les conditions de Deezer (27/10/2026), de Spotify (08/12/2026) et de Tidal interdisent
d'analyser leur contenu et d'en constituer une base ; l'API Spotify est limitée à 5 utilisateurs sans entreprise
vérifiée. Lecture des textes officiels, pas un avis juridique.

**B. YouTube pour l'écoute, puis vitrine (choisie, à faire en premier)** : plan complet, décisions de l'autrice et
lots dans **`docs/plan-youtube-vitrine.md`**. En local, seule l'écoute change ; en ligne, un set, une réserve et YouTube,
sans Deezer ni Spotify. Un site statique était d'abord écarté, car il obligeait à réécrire en TypeScript les règles
écrites en SQL. **Retenu finalement le 15/12/2026** : les enchaînements sont calculés d'avance par le SQL (`make showcase-static`).

**C. Ouvrir Mixin à tous (plus tard, après B)** : chacun importe et analyse sa musique.
- Import par fichier CSV (Tidal et autres, par un outil d'export) : sans API, mais n'apporte ni le son ni, sans doute,
  le BPM et la tonalité. L'API de Tidal est écartée (analyse, mélange et transfert interdits sans accord écrit).
- BPM et tonalité, **non résolu**. Pistes : les fichiers audio de l'utilisateur analysés dans son navigateur
  (Essentia.js, dépendance à demander, précision à mesurer ; ne sert pas à qui n'a que du streaming) ; GetSongBPM
  (clé, lien vers leur site obligatoire, couverture à mesurer). Écartés : ReccoBeats (59 % de couverture, tonalité
  3/9), AcousticBrainz (arrêté en 2022), YouTube (téléchargement et extraction du son interdits).
- Comptes (mot de passe, invitations, lien magique) : voir « Système de compte à nous » plus bas.
- Quotas, limites d'appels, pages légales, suppression de compte : voir `docs/mise-en-ligne.md`.

## Autres chantiers

À faire (ajouté le 29/11/2026, ordre et plan à valider avant de coder) :
- **Vrai front, vraie identité visuelle** : piste X choisie sur les maquettes (pas de Figma). Fait le 11/12/2026 :
  polices, tokens, mixins, menu, nom « Mixin ». Vinyle, en-tête de la playlist, Catalogue et Accueil (salut, playlist en cours à
  reprendre, analyses en attente) faits le 11/12/2026. Boutons des lignes en taille compacte (`.small`, 32 px).
  À décider : menu « ⋯ » de la maquette (changement d'interface), tableau du Catalogue sur téléphone.
- **Système de compte à nous** (décidé le 29/11/2026 avec `/grill-me`) : pour que d'autres (amis DJ, recruteurs)
  utilisent l'appli sans Spotify ; Spotify devient un compte associé (import, export). L'étape 1 sert à la
  vitrine (B), les autres à l'ouverture (C) ; une étape à la fois, plan validé avant chacune :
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
  dit). Pas de second avis en l'état. Pas vérifié : jeton utilisateur, conditions d'utilisation.
- ~~**Outillage Claude Code**~~ : fait le 29/11/2026 (hooks, réglages, 4 skills de Matt Pocock adaptées ; voir
  `docs/outillage.md`). Une skill est du texte exécuté comme consigne : toujours la lire avant d'en importer une autre.
- **CI/CD** : ~~CI~~ écrite le 29/11/2026 (voir `docs/outillage.md`), simulée en local sur une base vide, verte au
  premier passage sur GitHub. Reste le déploiement continu, qui dépend de l'hébergeur (pas encore choisi,
  voir `docs/mise-en-ligne.md`).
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
fait aux platines). À décider : journal « déjà joué », version extended (recherche Spotify limitée à 10
résultats), « energy boost » +7 (changerait la règle d'enchaînement), corrections globales (admin).

Retiré (16/10/2026) : **export M3U** (aucun chemin de fichier audio : il serait vide).

Hors V2 (ne pas anticiper) : partage/commentaires, embeddings (pgvector) et recherche par texte,
génération de playlist par LLM.

## Vidéo de présentation (décidée le 16/12/2026 avec `/grill-me`)

Une minute au plus, muette, textes à l'écran, deux exports (`mixin-fr.mp4`, `mixin-en.mp4`), moins de 10 Mo chacun,
1920 × 1080. Filmée sur la **version locale** par un script versionné dans `tools/video/` (Playwright pour piloter et
filmer le navigateur, ffmpeg pour assembler), avec son propre `package.json`, séparé de l'appli ; Node et ffmpeg
installés par Homebrew sur la machine. Connexion faite **par l'auteur** une fois dans la fenêtre du script ; session
gardée hors du dépôt. Données montrées : le set « pop-dance/house gp » (déjà public dans la démo), rien de personnel ;
chaque image relue avant livraison. Déroulé : accueil, set (disque, transitions, ⚠), suggestions, réparation,
courbe du BPM, Explorer, fin (liens). Hébergement : page « Projet » (`web/public/`) et README (image d'aperçu qui mène à la page
« Projet » : un MP4 du dépôt appelé par chemin relatif ne s'y lit pas ; glisser le fichier dans l'éditeur de GitHub
reste possible, à faire par l'auteur). Écarté : Remotion
(plus lourd, licence payante en entreprise).
