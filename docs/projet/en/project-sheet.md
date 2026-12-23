# Mixin: project sheet

*Version française : [fiche-projet.md](../fiche-projet.md)*

**Live demo: https://tzenf.github.io/mixin/** · **Code: https://github.com/TzenF/mixin**

## In short

Mixin helps prepare a DJ set: for each track, it suggests the tracks that mix best by tempo (BPM) and key
(Camelot wheel), and shows the quality of every transition in a set.

| | |
|---|---|
| Period | October to December 2026, 15 to 20 hours a week |
| Team | one person: design, development, testing, visual design |
| Stack | Angular 22, Python 3.13 / FastAPI, PostgreSQL, Redis, Essentia, Docker |
| Checks | back-end and front-end tests, lint and build on every push (CI) |

The application itself is in French; this sheet, the specification and the presentation pages of the demo
are also available in English.

## Context

Preparing a set means finding an order where each track flows into the next without a break in tempo or key.
Existing tools (such as Mixgraph) give numbers per track, but no view of the whole set, and the keys published
online are not always right (one example in `spikes/README.md`). The author of the project is a DJ and its first user:
every feature was judged on real sets.

## Role

The whole project, from idea to release:

- **product**: needs, priorities, and ideas dropped with their reason (`docs/feuille-de-route.md`);
- **feasibility**: five measured tests before writing code (`spikes/README.md`), which chose the audio source and
  ruled out two leads;
- **architecture and code**: database, API, analysis worker, interface;
- **visual design**: a dark theme where each colour stands for one key (`docs/design.md`);
- **tooling**: CI, automatic demo publishing, and a working framework for the coding assistant Claude Code (see
  below).

## Technical choices

| Choice | Reason |
|---|---|
| Mixing rule **in SQL** (`transition`, `transition_score`) | Written in one place only; the API, the suggestions and the demo all call it |
| BPM and key: **one row per source**, never overwritten | The value shown is picked when read: own correction, then shared correction, then measurement |
| **Essentia** on the 30-second Deezer preview, found by ISRC | Best measured result: on 9 checked tracks, root note right 9 times and full key (major or minor included) confirmed 6 times; the competing service covered 59 % of tracks |
| **Audio never stored** | The preview is analysed then deleted: only the numbers remain |
| Layers `api → services → domain ← adapters` | `domain` is tested without a database or network, the SQL rule on a real PostgreSQL database; `services` calls the `adapters` directly, with no interface as long as there is only one per need |
| Angular with signals and standalone components | A learning choice; strict structure |
| Long tasks in **Redis + arq** | An analysis takes several seconds: outside the HTTP request |

## The hard part: a faithful online demo with no server

**The problem.** A portfolio project should be one click away from being tried. But the full application needs a
server, a database and a worker. More importantly, a check of the terms of use (December 2026) showed that
Deezer, Spotify and Tidal **forbid analysing their content**: audio analysis cannot go online, whatever the host.

**The solution.**

- Tempo and key were taken from the author's own audio files, not from a streaming service.
- Transitions between the 75 tracks are **precomputed by the same SQL functions** as the application
  (`make showcase-static`), for six BPM tolerances. The browser never recomputes the rule: the
  transition values cannot drift from those of the application.
- A fake server in the browser answers the API calls; a test compares each of its responses with those of the real
  API, field by field. The same Angular code runs locally and online; changes stay
  in the tab.
- What cannot be online stays visible, greyed out, with its real reason, and the Explorer and the Spotify import
  have a preview page with a real screenshot.

**The result.** A static site on GitHub Pages (127 kB of compressed data), published automatically after every
green CI run on `main`, with no cost and no server to watch.

## Concrete outcome

- **Live demo**: a real set, free to edit, no account needed.
- **Clean repository**: README, MIT licence, decisions documented in `docs/`, a history free of secrets (audited
  before publishing), green CI.
- **Real use**: the application is used to prepare the author's sets. A measurement on four of those sets even
  changed the display rule: tempo drives the choice (92 to 97 % of transitions within tolerance), not key.

Related documents: [specification and diagrams](specification.md) ·
[working with Claude Code](claude-code.md) · [the thoughtful details](details.md).

## Working with Claude Code

The code was written with **Claude Code**, Anthropic's coding assistant. The author decides what gets built,
approves each plan, checks the result and authorises every commit. What makes this reliable is the framework
built around the assistant:

- a **`CLAUDE.md`** under 100 lines: five hard rules (no commit without approval, no dependency without asking,
  migrations never edited, no secrets, no audio stored) and a "before doing X, read Y" table pointing to `docs/`;
- **`docs/` as memory**: decisions and rejected alternatives, known pitfalls, an inventory of existing code so
  nothing gets written twice;
- **three hooks** that block what a rule alone cannot guarantee: editing a migration, rewriting git history,
  skipping formatting;
- **skills** adapted to the project: test first, bug diagnosis, removing visual clichés;
- a verification rule: `make lint` and `make test` before saying "done", and a browser check for every screen.

Details: [claude-code.md](claude-code.md).
