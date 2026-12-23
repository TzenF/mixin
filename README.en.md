# Mixin

*Version française : [README.md](README.md)*

A DJ set preparation tool: for each track, the tracks that mix best by tempo (BPM) and key (Camelot wheel), and a
set where every transition can be seen at a glance.

**Live demo: https://tzenf.github.io/mixin/**: a real set, free to edit, no account needed. The application is
in French; its presentation pages can be read in English.

[![One-minute presentation video](web/public/demo/mixin-en.jpg)](https://tzenf.github.io/mixin/projet/)

*A one-minute presentation video, on the site's "Project" page (choose EN).*

A personal and portfolio project, designed and built by one person. Inspired by
[Mixgraph](https://www.mixgraph.io), with its own choices: a mixing rule written in SQL, in-house audio analysis,
and playlists that live in the application (Spotify is only an export destination).

## Project documents

- [Project sheet](docs/projet/en/project-sheet.md): context, role, technical choices, the hard part, outcome.
- [Specification](docs/projet/en/specification.md): requirements, constraints, architecture, database and
  sequence diagrams.
- [Working with Claude Code](docs/projet/en/claude-code.md): the framework built around the coding assistant.
- [The thoughtful details](docs/projet/en/details.md): what is not obvious at first glance, like each set's cover
  drawn from its Camelot wheel.

The working documentation in `docs/` (decisions, pitfalls, design rules) is in French.

## What the application does

- **Suggestions**: for a track, the compatible tracks ranked by score (same key, neighbouring key, relative key,
  half or double tempo, BPM gap adjustable from 2 to 12 %).
- **Sets**: drag-and-drop ordering, quality of each transition, BPM curve, length and time slot, undo. What fits
  between two tracks, bridges when nothing mixes directly, suggested order, tracks to remove to fit a time slot.
- **Catalogue**: filters by BPM, key, favourites, and "mixes with my set". Key map.
- **Listening** through YouTube, without leaving the page; the video follows from page to page.
- **Local version only**: Spotify import and export, audio analysis (Essentia), Explorer (Deezer charts and
  editorial playlists analysed every day), manual corrections, transition ratings, suggested order and tracks to
  remove.

## The online demo

A static site on GitHub Pages, with no server and no database:

- transitions between the 75 tracks are **precomputed by the same SQL functions** as the application
  (`make showcase-static`); the front end never recomputes the rule;
- a fake server in the browser answers the API calls; changes stay in the tab and are lost on reload;
- what is missing stays visible, with its real reason: the terms of Deezer and Spotify forbid analysing their
  content, and the Spotify API is limited to five accounts registered by hand; other features simply need the
  server.

The tempo and key of the demo tracks were taken from the author's own audio files: they come neither from Mixin's
analysis nor from a streaming service.

## Tech stack

| Part | Choice |
|---|---|
| Front end | Angular 22 (standalone components, signals), Vitest |
| API | Python 3.13, FastAPI, Pydantic, psycopg 3 |
| Database | PostgreSQL: schema, mixing rule and suggestions as SQL functions |
| Long tasks | Redis and arq; audio analysis with Essentia, the preview is deleted after measuring |
| Tooling | Docker Compose, Makefile, ruff, ESLint, Prettier, GitHub Actions (CI and demo publishing) |

## Architecture

```
web/        Angular            calls /api/*; in the demo, an interceptor answers instead of the server
backend/    FastAPI + worker   one codebase, two images (api, worker)
db/         SQL migrations     numbered, never edited afterwards
docs/       decisions          architecture, design rules, pitfalls, roadmap (in French)
spikes/     feasibility        measurements that guided the choices (BPM, key, energy)
```

The back end follows layers: `api` (HTTP routes) → `services` (use cases) → `domain` (pure logic). `domain` imports
neither database nor network and is tested on its own. The mixing rule is in SQL and is tested on a real PostgreSQL
database. `services` calls the `adapters` (PostgreSQL, Redis, Spotify, Deezer, YouTube) directly, with no interface as
long as there is only one per need. SQL queries only live in `adapters`.

A few data model choices ([`db/migrations/`](db/migrations/)):

- BPM and key: **one row per source**, never overwritten; the value shown is chosen when read
  (`effective_features`: the user's correction, then a shared correction, then the Essentia measurement).
- Mixing rule in two pure functions, `transition` and `transition_score`, called by `suggest_tracks` and by the
  demo export.
- Audio is never stored: only the measured numbers are kept.

## Running the local version

Requirements: Docker and Docker Compose, a Spotify developer account (Client ID); a YouTube Data API key is
optional.

```bash
cp .env.example .env
```

Fill in `.env` following its comments (Spotify Client ID, encryption key), then:

```bash
make up
```

| Service | Address |
|---|---|
| Application | http://localhost:4200 (not `127.0.0.1`: YouTube blocks playback there) |
| API, interactive docs | http://127.0.0.1:8000/docs |
| PostgreSQL | `make psql` |

The first start takes a few minutes (Essentia image, npm dependencies). Ports are only open on the local machine.

### Try it without Spotify

The demo set in a real database, served by the API and the SQL functions. It needs a new database: the command refuses
one that already holds an account. No `.env` and no worker (no audio analysis):

```bash
DEV_LOGIN=true docker compose up -d --build --wait db redis api web
make seed-dev
```

Then “Compte d'essai” on http://localhost:4200/connexion. This button has no password: it only exists in development,
with `DEV_LOGIN=true`, and the app refuses to start in production with that setting.

## Commands

```bash
make test          # back-end (pytest) and front-end (Vitest) tests
make lint          # ruff (back end), ESLint and Prettier (front end)
make build-front   # production build, budgets included
make logs          # container logs
make down          # stop
make backup        # database backup (make restore FILE=… to put it back)
```

See the demo locally: "Try the demo" button on the home page. Regenerate its data after changing the set or
the rule: `make showcase-static`.

## Licence

Code under the [MIT](LICENSE) licence. Exceptions, each under its own licence:

- **Essentia** (audio analysis, worker image only): AGPL-3.0; the worker that uses it is subject to the AGPL, the
  rest of the code does not depend on it.
- **Fonts** Inter and Big Shoulders Display: SIL Open Font License ([`web/public/fonts/`](web/public/fonts/)).
- **Claude Code skills** adapted from third-party projects: MIT, original licences in
  [`.claude/skills/`](.claude/skills/).
- **Tracks of the demo set**: titles and artists quoted for information; the videos stay on YouTube, no audio
  file is published.
