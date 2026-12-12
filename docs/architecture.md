# Architecture et décisions

> À lire avant de toucher au schéma, à la règle d'enchaînement ou aux couches, et avant de proposer une technologie.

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
  lettre, acceptée le 16/10/2026 : une seule note change) 0.75, ±2 crans 0.50 ; tout le reste est hors règle.
  Le score complet (60 % tonalité pondérée par la confiance, 40 % tempo) n'est écrit que dans `transition_score`.
- **Seul le tempo alerte (⚠)** quand l'appli montre un set (12/12/2026, `describeTransition`) : une tonalité éloignée
  est une information. Mesuré sur quatre sets de l'autrice : 73 enchaînements sur 112 hors règle, dont 69 pour la
  seule tonalité, alors qu'ils sonnent bien ; elle choisit au tempo (92 à 97 % dans la tolérance), pas à la tonalité.
  Les **suggestions, ponts et places restent stricts** sur les deux, et « Proposer un ordre » aussi.

Migrations : le dossier est monté dans `/docker-entrypoint-initdb.d`, donc **exécuté seulement sur un volume
vide**. Nouveau fichier numéroté. Pour ne pas effacer les données de dev (`make reset-db` efface tout) : écrire la
migration **idempotente** (`CREATE OR REPLACE`, `IF NOT EXISTS`) et l'appliquer avec
`docker compose exec -T db psql -U dj -d dj -f /docker-entrypoint-initdb.d/00X_….sql`. Une fonction SQL
réécrite se vérifie avant/après dans une transaction `REPEATABLE READ` (résultats identiques, sinon `ROLLBACK`).

## Analyse audio (résultats des spikes, voir `spikes/README.md`)

- Source : **extrait Deezer de 30 s, retrouvé par ISRC** (`GET api.deezer.com/track/isrc:<ISRC>`).
- Essentia : `RhythmExtractor2013(method="multifeature")` pour le BPM, `KeyExtractor(profileType="edma")` pour
  la tonalité.
- Erreur typique : **tonique juste, majeur/mineur inversé** → `CamelotKey.parallel()` et bouton
  « inverser majeur/mineur » dans l'interface.
- Beatport/Mixgraph ne sont pas une vérité terrain ; Hooktheory (transcriptions humaines) est la meilleure référence.
