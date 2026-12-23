# Mixin

*English version: [README.en.md](README.en.md)*

Outil d'aide à la préparation de sets DJ : pour chaque morceau, les titres qui s'enchaînent le mieux selon le
tempo (BPM) et la tonalité (roue de Camelot), et un set dont on voit d'un coup d'œil chaque transition.

**Démo en ligne : https://tzenf.github.io/mixin/** : un vrai set, modifiable librement, sans compte.

[![Vidéo de présentation, une minute](web/public/demo/mixin-fr.jpg)](https://tzenf.github.io/mixin/projet/)

*Vidéo de présentation d'une minute, sur la page « Projet » du site.*

Projet personnel et de portfolio, conçu et développé par une seule personne. Inspiré de
[Mixgraph](https://www.mixgraph.io), avec ses propres choix : une règle d'enchaînement écrite en SQL, une analyse
audio maison, et des playlists qui vivent dans l'application (Spotify n'est qu'une destination d'export).

## Documents du projet

- [Fiche projet](docs/projet/fiche-projet.md) : contexte, rôle, choix techniques, difficulté réglée, résultat.
- [Cahier des charges](docs/projet/cahier-des-charges.md) : exigences, contraintes, architecture, diagrammes de la
  base et du parcours d'un morceau.
- [Travailler avec Claude Code](docs/projet/claude-code.md) : le cadre conçu autour de l'assistant de code.
- [Les détails soignés](docs/projet/details.md) : ce qui ne se voit pas au premier coup d'œil, comme la pochette
  de chaque set faite de sa roue de Camelot.

## Ce que fait l'application

- **Suggestions** : pour un morceau, les titres compatibles classés par score (tonalité identique, voisine,
  relative, demi ou double tempo, écart de BPM réglable de 2 à 12 %).
- **Sets** : ordre par glisser-déposer, qualité de chaque transition, courbe du BPM, durée et créneau, annulation.
  Ce qui passe entre deux morceaux, ponts quand rien ne s'enchaîne directement, ordre proposé, morceaux à retirer
  pour tenir un créneau.
- **Catalogue** : filtres par BPM, tonalité, favoris, et « s'enchaîne avec mon set ». Carte des tonalités.
- **Écoute** par YouTube, sans quitter la page ; la vidéo suit d'une page à l'autre.
- **Version locale seulement** : import et export Spotify, analyse audio (Essentia), Explorer (tops et playlists
  éditoriales Deezer analysés chaque jour), corrections manuelles, notes des transitions, ordre proposé et morceaux
  à retirer.

## La démo en ligne

Un site statique sur GitHub Pages, sans serveur ni base de données :

- les enchaînements entre les 75 morceaux sont **précalculés par les mêmes fonctions SQL** que l'application
  (`make showcase-static`) ; le front ne recalcule jamais la règle ;
- un faux serveur dans le navigateur répond aux appels de l'API ; les modifications restent dans l'onglet et
  s'effacent au rechargement ;
- ce qui manque reste visible, avec sa vraie raison : les conditions de Deezer et de Spotify interdisent
  d'analyser leur contenu, et l'API Spotify est limitée à cinq comptes déclarés à la main ; d'autres fonctions
  ont simplement besoin du serveur.

Le tempo et la tonalité des morceaux de la démo ont été relevés sur les fichiers audio de l'auteur : ils ne viennent ni
de l'analyse de Mixin, ni d'un service de streaming.

## Pile technique

| Partie | Choix |
|---|---|
| Front | Angular 22 (composants standalone, signals), Vitest |
| API | Python 3.13, FastAPI, Pydantic, psycopg 3 |
| Base | PostgreSQL : schéma, règle d'enchaînement et suggestions en fonctions SQL |
| Tâches longues | Redis et arq ; analyse audio avec Essentia, l'extrait est supprimé après mesure |
| Outillage | Docker Compose, Makefile, ruff, ESLint, Prettier, GitHub Actions (CI et publication de la démo) |

## Architecture

```
web/        Angular            appelle /api/* ; en démo, un intercepteur répond à la place du serveur
backend/    FastAPI + worker   une base de code, deux images (api, worker)
db/         migrations SQL     numérotées, jamais modifiées après coup
docs/       décisions          architecture, charte, pièges, feuille de route
spikes/     faisabilité        mesures qui ont guidé les choix (BPM, tonalité, énergie)
```

Le backend suit des couches : `api` (routes HTTP) → `services` (cas d'usage) → `domain` (logique pure). `domain`
n'importe ni base ni réseau et se teste seul. La règle d'enchaînement est en SQL et se teste sur une vraie base
PostgreSQL. `services` appelle directement les `adapters` (PostgreSQL, Redis, Spotify, Deezer, YouTube), sans interface
tant qu'il n'y en a qu'un par besoin. Les requêtes SQL ne vivent que dans `adapters`.

Quelques choix du modèle de données ([`db/migrations/`](db/migrations/)) :

- BPM et tonalité : **une ligne par source**, jamais écrasée ; la valeur affichée est choisie à la lecture
  (`effective_features` : correction de l'utilisateur, puis correction commune, puis mesure Essentia).
- Règle d'enchaînement en deux fonctions pures, `transition` et `transition_score`, appelées par
  `suggest_tracks` et par l'export de la démo.
- L'audio n'est jamais stocké : seuls les chiffres mesurés sont gardés.

Le détail est dans [`docs/architecture.md`](docs/architecture.md).

## Lancer la version locale

Prérequis : Docker et Docker Compose, un compte développeur Spotify (Client ID) ; une clé YouTube Data API est
facultative.

```bash
cp .env.example .env
```

Renseigner `.env` en suivant ses commentaires (Client ID Spotify, clé de chiffrement), puis :

```bash
make up
```

| Service | Adresse |
|---|---|
| Application | http://localhost:4200 (pas `127.0.0.1` : YouTube y bloque la lecture) |
| API, documentation interactive | http://127.0.0.1:8000/docs |
| PostgreSQL | `make psql` |

Le premier lancement prend quelques minutes (image d'Essentia, dépendances npm). Les ports ne sont ouverts que
sur la machine locale.

### Essayer sans Spotify

Le set de la démo dans une vraie base, servi par l'API et les fonctions SQL. Il faut une base neuve : la commande
refuse celle qui contient déjà un compte. Sans `.env` ni worker (aucune analyse audio) :

```bash
DEV_LOGIN=true docker compose up -d --build --wait db redis api web
make seed-dev
```

Puis « Compte d'essai » sur http://localhost:4200/connexion. Ce bouton n'a pas de mot de passe : il n'existe qu'en
développement, avec `DEV_LOGIN=true`, et l'application refuse de démarrer en production avec ce réglage.

## Commandes

```bash
make test          # tests backend (pytest) et front (Vitest)
make lint          # ruff (back), ESLint et Prettier (front)
make build-front   # build de production, budgets compris
make logs          # journaux des conteneurs
make down          # arrêt
make backup        # sauvegarde de la base (make restore FILE=… pour la remettre)
```

Voir la démo en local : bouton « Essayer la démo » sur l'accueil. Régénérer ses données après un
changement du set ou de la règle : `make showcase-static`.

## Licence

Code sous licence [MIT](LICENSE). Exceptions, chacune sous sa propre licence :

- **Essentia** (analyse audio, image du worker seulement) : AGPL-3.0 ; le worker qui l'utilise est soumis à
  l'AGPL, le reste du code n'en dépend pas.
- **Polices** Inter et Big Shoulders Display : SIL Open Font License ([`web/public/fonts/`](web/public/fonts/)).
- **Skills Claude Code** adaptées de projets tiers : MIT, licences d'origine dans [`.claude/skills/`](.claude/skills/).
- **Morceaux du set de démonstration** : titres et artistes cités à titre d'information ; les vidéos restent
  sur YouTube, aucun fichier audio n'est publié.
