# Mixin : cahier des charges

*English version: [specification.md](en/specification.md)*

Ce cahier des charges est **rédigé après coup** : il rassemble les besoins et les décisions prises au fil du
projet, telles qu'elles sont tracées dans `docs/` et `spikes/`. Les diagrammes sont en Mermaid : GitHub les
dessine directement.

## 1. Objectif

Réduire le temps de préparation d'un set DJ : trouver un ordre de passage où les morceaux s'enchaînent sans
rupture de tempo ni de tonalité, et voir d'un coup d'œil où un set coince.

**Indicateurs de réussite**

- une suggestion de morceaux compatibles en moins d'une seconde ;
- chaque transition d'un set qualifiée (tonalité, écart de BPM) et lisible sans ouvrir de détail ;
- l'application sert à préparer de vrais sets, pas seulement à la démonstration.

## 2. Utilisateurs

| Profil | Besoin | Accès |
|---|---|---|
| DJ (l'auteur du projet) | préparer ses sets à partir de ses playlists Spotify | version locale complète |
| Visiteur du portfolio | comprendre et essayer l'outil en une minute | démo en ligne, sans compte |

## 3. Cas d'utilisation

```mermaid
flowchart LR
    DJ([DJ])
    V([Visiteur de la démo])

    subgraph PARTOUT["Démo en ligne et version locale"]
        direction TB
        UC3("Chercher les morceaux qui s'enchaînent")
        UC4("Construire et réordonner un set")
        UC5("Réparer une transition : pont, chemin, place")
        UC6("Tenir un créneau horaire")
        UC7("Écouter un morceau")
    end

    subgraph LOCAL["Version locale seulement"]
        direction TB
        UC1("Importer ses playlists")
        UC2("Faire analyser BPM et tonalité")
        UC8("Corriger un BPM ou une tonalité")
        UC9("Explorer les tops et playlists éditoriales")
        UC10("Exporter le set")
    end

    SP[[Spotify]]
    DZ[[Deezer]]
    YT[[YouTube]]

    V --- PARTOUT
    DJ --- PARTOUT
    DJ --- LOCAL
    UC7 -.- YT
    UC1 -.- SP
    UC10 -.- SP
    UC2 -.- DZ
    UC9 -.- DZ
```

Le visiteur de la démo a accès aux cas 3, 4 et 7, et à une partie des cas 5 et 6 : ponts et chemins sont proposés, mais
pas la meilleure place d'un morceau ; la durée du set est calculée, mais pas quoi retirer. Les autres ont besoin du serveur ou sont interdits en ligne (voir § 6).

## 4. Exigences fonctionnelles

Priorités : **M** indispensable, **S** important, **C** confort. Toutes celles listées ici sont livrées.

| N° | Exigence | Priorité |
|---|---|---|
| F1 | Importer les playlists Spotify de l'utilisateur, et ses morceaux | M |
| F2 | Mesurer le BPM et la tonalité de chaque morceau, sans stocker l'audio | M |
| F3 | Suggérer les morceaux compatibles avec un morceau, classés par score, avec une tolérance de BPM réglable (2 à 12 %) | M |
| F4 | Afficher un set avec la qualité de chaque transition, et le réordonner par glisser-déposer ou au clavier | M |
| F5 | Exporter un set vers Spotify (playlist privée, mise à jour au réexport) et en texte | M |
| F6 | Corriger un BPM (×2, ÷2) ou une tonalité ; la correction personnelle passe avant la mesure | S |
| F7 | Annuler la dernière modification d'un set | S |
| F8 | Proposer un pont, ou un chemin de 2 à 4 morceaux, entre deux morceaux qui ne s'enchaînent pas | S |
| F9 | Proposer un ordre qui minimise les transitions refusées | S |
| F10 | Calculer la durée d'un set et proposer quoi retirer pour tenir un créneau | S |
| F11 | Filtrer le catalogue (BPM, tonalité, favoris, « s'enchaîne avec mon set ») ; carte des tonalités et des BPM | S |
| F12 | Écouter un morceau sans quitter la page | S |
| F13 | Explorer les tops et playlists éditoriales Deezer, analysés chaque jour | C |
| F14 | Noter une transition de 1 à 5 | C |
| F15 | Démo publique sans compte, avec un vrai set modifiable | M |

## 5. Exigences non fonctionnelles

| Domaine | Exigence |
|---|---|
| Performance | suggestions en moins d'une seconde ; pont : 36 ms pour 5 recherches ; chemin : 1,8 s au plus sur 906 morceaux |
| Fiabilité des données | BPM et tonalité gardés par source, jamais écrasés ; la valeur affichée est calculée à la lecture |
| Sécurité | session en cookie `HttpOnly` révocable ; jetons Spotify chiffrés en base ; aucun secret dans le dépôt ; ports ouverts sur la machine locale seulement |
| Qualité | tests back et front, lint et build de production à chaque push (CI) ; une docstring par fonction |
| Accessibilité | navigation au clavier, réordonnancement au clavier, contraste du texte de 4,5:1 au moins, mouvement réduit respecté |
| Responsive | utilisable sur téléphone (375 px de large) |
| Coût | démo publique gratuite et sans serveur à maintenir |

## 6. Contraintes

- **Juridiques.** Deezer, Spotify et Tidal interdisent l'analyse de leur contenu : l'analyse audio reste dans la
  version locale. L'API Spotify en mode développement est limitée à cinq comptes déclarés à la main.
- **Audio.** Aucun fichier audio stocké : l'extrait de 30 s est analysé puis supprimé.
- **Techniques.** Essentia n'existe pas pour Linux ARM : le worker tourne en x86_64. Essentia est sous AGPL : le
  code est public, sous licence MIT pour le reste.
- **Moyens.** Une personne, 15 à 20 h par semaine : petits pas, une fonctionnalité testée à la fois.

## 7. Hors périmètre (écarté, avec la raison)

| Idée | Raison |
|---|---|
| Énergie des morceaux | mesurée sur l'extrait : ne prédit pas la note de la DJ (corrélation 0,07) |
| Enchaînement calé sur le tempo à l'écoute | construit puis retiré : pas convaincant à l'usage |
| Service ReccoBeats pour la tonalité | 59 % de couverture, tonalité juste 3 fois sur 9 |
| Laisser une IA choisir les morceaux | elle propose des enchaînements faux ; une IA pourra seulement traduire une demande en filtres |
| Précalculer toutes les paires en base | le calcul à la volée suffit à cette échelle |

## 8. Architecture

```mermaid
flowchart TB
    subgraph NAV["Navigateur"]
        WEB[Front Angular]
        DEMO["Faux serveur de la démo<br/>données précalculées"]
    end

    subgraph SRV["Serveur local, Docker Compose"]
        API[API FastAPI]
        WRK["Worker d'analyse<br/>arq + Essentia"]
        PG[("PostgreSQL<br/>schéma, règle d’enchaînement, suggestions")]
        RD[("Redis<br/>file de tâches")]
    end

    subgraph EXT["Services externes"]
        SPO["Spotify<br/>connexion, import, export"]
        DZR["Deezer<br/>extraits de 30 s, tops"]
        YTB["YouTube<br/>lecture"]
    end

    GH["GitHub Pages<br/>démo statique"]

    WEB -- "/api/*" --> API
    WEB -. "en démo : intercepté" .-> DEMO
    API --> PG
    API -- "met en file" --> RD
    RD --> WRK
    WRK --> PG
    API --> SPO
    WRK --> DZR
    WEB --> YTB
    PG -- "make showcase-static" --> GH
    GH --> WEB
```

Le backend suit des couches : `api` (routes) → `services` (cas d'usage) → `domain` (logique pure). `services` appelle
directement les `adapters` (PostgreSQL, Redis, Spotify, Deezer, YouTube), sans interface tant qu'il n'y en a qu'un par
besoin. La règle d'enchaînement est en SQL, dans les migrations ; les requêtes ne vivent que dans `adapters`.

## 9. Schéma de la base (tables principales)

```mermaid
erDiagram
    app_user ||--o{ music_account : "relie"
    app_user ||--o{ user_session : "ouvre"
    app_user ||--o{ playlist : "possède"
    app_user ||--o{ favorite : "marque"
    app_user ||--o{ transition_rating : "note"
    track ||--o{ track_artist : ""
    artist ||--o{ track_artist : ""
    track ||--o{ track_external_id : "Spotify, Deezer"
    track ||--o{ track_analysis : "une ligne par source"
    track ||--o{ track_video : "vidéo YouTube"
    track ||--o{ favorite : ""
    playlist ||--o{ playlist_item : "contient"
    track ||--o{ playlist_item : ""
    playlist ||--o{ playlist_export : "exportée vers"
    playlist ||--o| playlist_undo : "dernier état"
    explore_source ||--o{ explore_item : "liste"
    track ||--o{ explore_item : ""

    track {
        uuid id
        text title
        text isrc
        int duration_ms
    }
    track_analysis {
        uuid track_id
        analysis_source source "manual ou essentia"
        uuid user_id "correction perso, sinon commune"
        numeric bpm
        smallint camelot_num "1 à 12"
        char camelot_letter "A mineur, B majeur"
        real key_confidence
    }
    playlist {
        uuid id
        uuid owner_id
        text name
        int slot_minutes
    }
    playlist_item {
        uuid playlist_id
        uuid track_id
        int position
    }
```

La valeur affichée vient de la fonction SQL `effective_features(user)` : correction personnelle, puis correction
commune, puis mesure Essentia. La règle d'enchaînement n'est écrite qu'une fois, dans `transition` et
`transition_score`, appelées par `suggest_tracks` et par l'export de la démo.

## 10. Parcours d'un morceau

```mermaid
sequenceDiagram
    actor DJ
    participant WEB as Front
    participant API as API
    participant SPO as Spotify
    participant RD as Redis
    participant WRK as Worker
    participant DZR as Deezer
    participant PG as PostgreSQL

    DJ->>WEB: importer une playlist
    WEB->>API: POST /api/spotify/playlists/{id}/import
    API->>SPO: lire la playlist (titres, ISRC)
    API->>PG: morceaux, identifiants externes, analyse « pending »
    API->>RD: une tâche d'analyse par morceau
    RD->>WRK: tâche
    WRK->>DZR: extrait de 30 s retrouvé par ISRC
    WRK->>WRK: Essentia : BPM, tonalité, temps
    WRK->>WRK: supprime l'extrait
    WRK->>PG: chiffres seulement (track_analysis)
    DJ->>WEB: ouvrir les suggestions d'un morceau
    WEB->>API: GET /api/tracks/{id}/suggestions
    API->>PG: suggest_tracks (effective_features + transition_score)
    PG-->>API: morceaux compatibles, classés
    API-->>WEB: liste et score de chaque transition
```

## 11. Livraison

- **Version locale** : `make up` démarre tout (front, API, worker, base, Redis).
- **Démo** : GitHub Actions publie le site statique sur GitHub Pages après chaque CI verte sur `main`.
- **Documentation** : README, `docs/` (décisions, pièges, charte), [fiche projet](fiche-projet.md).
