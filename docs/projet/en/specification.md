# Mixin: specification

*Version française : [cahier-des-charges.md](../cahier-des-charges.md)*

This specification was **written after the fact**: it gathers the needs and decisions made during the project, as
recorded in `docs/` and `spikes/`. The diagrams are in Mermaid: GitHub draws them directly.

## 1. Goal

Cut the time it takes to prepare a DJ set: find a running order where tracks flow into each other without a break
in tempo or key, and see at a glance where a set gets stuck.

**Success criteria**

- a suggestion of compatible tracks in under a second;
- every transition of a set qualified (key, BPM gap) and readable without opening any detail;
- the application is used to prepare real sets, not only for the demo.

## 2. Users

| Profile | Need | Access |
|---|---|---|
| DJ (the author, first user) | prepare sets from Spotify playlists | full local version |
| Portfolio visitor | understand and try the tool in one minute | online demo, no account |

## 3. Use cases

```mermaid
flowchart LR
    DJ([DJ])
    V([Demo visitor])

    subgraph EVERYWHERE["Online demo and local version"]
        direction TB
        UC3("Find tracks that mix well")
        UC4("Build and reorder a set")
        UC5("Fix a transition: bridge, path, placement")
        UC6("Fit a time slot")
        UC7("Listen to a track")
    end

    subgraph LOCAL["Local version only"]
        direction TB
        UC1("Import playlists")
        UC2("Have BPM and key analysed")
        UC8("Correct a BPM or a key")
        UC9("Explore charts and editorial playlists")
        UC10("Export the set")
    end

    SP[[Spotify]]
    DZ[[Deezer]]
    YT[[YouTube]]

    V --- EVERYWHERE
    DJ --- EVERYWHERE
    DJ --- LOCAL
    UC7 -.- YT
    UC1 -.- SP
    UC10 -.- SP
    UC2 -.- DZ
    UC9 -.- DZ
```

The demo visitor has access to use cases 3, 4 and 7, and to part of use cases 5 and 6: bridges and paths are offered, but
not the best place for a track; the length of the set is computed, but not what to remove. The others need the server or are forbidden online (see § 6).

## 4. Functional requirements

Priorities: **M** must have, **S** should have, **C** could have. All requirements listed here are delivered.

| No. | Requirement | Priority |
|---|---|---|
| F1 | Import the user's Spotify playlists and their tracks | M |
| F2 | Measure the BPM and key of each track, without storing audio | M |
| F3 | Suggest tracks compatible with a given track, ranked by score, with an adjustable BPM tolerance (2 to 12 %) | M |
| F4 | Show a set with the quality of each transition, and reorder it by drag and drop or with the keyboard | M |
| F5 | Export a set to Spotify (private playlist, updated on re-export) and as text | M |
| F6 | Correct a BPM (×2, ÷2) or a key; a personal correction wins over the measurement | S |
| F7 | Undo the last change to a set | S |
| F8 | Suggest a bridge, or a path of 2 to 4 tracks, between two tracks that do not mix | S |
| F9 | Suggest an order that minimises rejected transitions | S |
| F10 | Compute the length of a set and suggest what to remove to fit a time slot | S |
| F11 | Filter the catalogue (BPM, key, favourites, "mixes with my set"); map of keys and BPMs | S |
| F12 | Listen to a track without leaving the page | S |
| F13 | Explore Deezer charts and editorial playlists, analysed every day | C |
| F14 | Rate a transition from 1 to 5 | C |
| F15 | Public demo with no account, with a real, editable set | M |

## 5. Non-functional requirements

| Area | Requirement |
|---|---|
| Performance | suggestions in under a second; bridge: 36 ms for 5 searches; path: 1.8 s at most over 906 tracks |
| Data reliability | BPM and key kept per source, never overwritten; the value shown is computed when read |
| Security | revocable session in an `HttpOnly` cookie; Spotify tokens encrypted in the database; no secrets in the repository; ports open to the local machine only |
| Quality | back-end and front-end tests, lint and production build on every push (CI); a docstring for every function |
| Accessibility | keyboard navigation, keyboard reordering, text contrast of at least 4.5:1, reduced motion respected |
| Responsive | usable on a phone (375 px wide) |
| Cost | free public demo, with no server to maintain |

## 6. Constraints

- **Legal.** Deezer, Spotify and Tidal forbid analysing their content: audio analysis stays in the local version.
  The Spotify API in development mode is limited to five accounts registered by hand.
- **Audio.** No audio file is stored: the 30-second preview is analysed then deleted.
- **Technical.** Essentia does not exist for Linux ARM: the worker runs on x86_64. Essentia is AGPL-licensed: the
  code is public, under the MIT licence for the rest.
- **Means.** One person, 15 to 20 hours a week: small steps, one tested feature at a time.

## 7. Out of scope (rejected, with the reason)

| Idea | Reason |
|---|---|
| Track energy | measured on the preview: does not predict the DJ's rating (correlation 0.07) |
| Tempo-synced transition preview | built, then removed: not convincing in use |
| ReccoBeats service for keys | 59 % coverage, key right 3 times out of 9 |
| Letting an AI pick the tracks | it suggests wrong transitions; an AI could only translate a request into filters |
| Precomputing every pair in the database | computing on the fly is enough at this scale |

## 8. Architecture

```mermaid
flowchart TB
    subgraph NAV["Browser"]
        WEB[Angular front end]
        DEMO["Demo fake server<br/>precomputed data"]
    end

    subgraph SRV["Local server, Docker Compose"]
        API[FastAPI API]
        WRK["Analysis worker<br/>arq + Essentia"]
        PG[("PostgreSQL<br/>schema, mixing rule, suggestions")]
        RD[("Redis<br/>task queue")]
    end

    subgraph EXT["External services"]
        SPO["Spotify<br/>sign-in, import, export"]
        DZR["Deezer<br/>30-second previews, charts"]
        YTB["YouTube<br/>playback"]
    end

    GH["GitHub Pages<br/>static demo"]

    WEB -- "/api/*" --> API
    WEB -. "demo: intercepted" .-> DEMO
    API --> PG
    API -- "enqueues" --> RD
    RD --> WRK
    WRK --> PG
    API --> SPO
    WRK --> DZR
    WEB --> YTB
    PG -- "make showcase-static" --> GH
    GH --> WEB
```

The back end follows layers: `api` (routes) → `services` (use cases) → `domain` (pure logic). `services` calls the
`adapters` (PostgreSQL, Redis, Spotify, Deezer, YouTube) directly, with no interface as long as there is only one per
need. The mixing rule is in SQL, in the migrations; queries only live in `adapters`.

## 9. Database schema (main tables)

```mermaid
erDiagram
    app_user ||--o{ music_account : "links"
    app_user ||--o{ user_session : "opens"
    app_user ||--o{ playlist : "owns"
    app_user ||--o{ favorite : "marks"
    app_user ||--o{ transition_rating : "rates"
    track ||--o{ track_artist : ""
    artist ||--o{ track_artist : ""
    track ||--o{ track_external_id : "Spotify, Deezer"
    track ||--o{ track_analysis : "one row per source"
    track ||--o{ track_video : "YouTube video"
    track ||--o{ favorite : ""
    playlist ||--o{ playlist_item : "contains"
    track ||--o{ playlist_item : ""
    playlist ||--o{ playlist_export : "exported to"
    playlist ||--o| playlist_undo : "last state"
    explore_source ||--o{ explore_item : "lists"
    track ||--o{ explore_item : ""

    track {
        uuid id
        text title
        text isrc
        int duration_ms
    }
    track_analysis {
        uuid track_id
        analysis_source source "manual or essentia"
        uuid user_id "own correction, else shared"
        numeric bpm
        smallint camelot_num "1 to 12"
        char camelot_letter "A minor, B major"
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

The value shown comes from the SQL function `effective_features(user)`: personal correction, then shared
correction, then Essentia measurement. The mixing rule is written only once, in `transition` and
`transition_score`, called by `suggest_tracks` and by the demo export.

## 10. Life of a track

```mermaid
sequenceDiagram
    actor DJ
    participant WEB as Front end
    participant API as API
    participant SPO as Spotify
    participant RD as Redis
    participant WRK as Worker
    participant DZR as Deezer
    participant PG as PostgreSQL

    DJ->>WEB: import a playlist
    WEB->>API: POST /api/spotify/playlists/{id}/import
    API->>SPO: read the playlist (titles, ISRC)
    API->>PG: tracks, external ids, analysis "pending"
    API->>RD: one analysis task per track
    RD->>WRK: task
    WRK->>DZR: 30-second preview found by ISRC
    WRK->>WRK: Essentia: BPM, key, beats
    WRK->>WRK: delete the preview
    WRK->>PG: numbers only (track_analysis)
    DJ->>WEB: open a track's suggestions
    WEB->>API: GET /api/tracks/{id}/suggestions
    API->>PG: suggest_tracks (effective_features + transition_score)
    PG-->>API: compatible tracks, ranked
    API-->>WEB: list and score of each transition
```

## 11. Delivery

- **Local version**: `make up` starts everything (front end, API, worker, database, Redis).
- **Demo**: GitHub Actions publishes the static site to GitHub Pages after every green CI run on `main`.
- **Documentation**: README, `docs/` (decisions, pitfalls, design rules), [project sheet](project-sheet.md).
