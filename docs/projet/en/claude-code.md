# Working with Claude Code: the project's framework

*Version française : [claude-code.md](../claude-code.md)*

Mixin was coded with **Claude Code**, Anthropic's coding assistant, which reads the repository, runs commands and
edits files. This document describes the framework (the "harness") set up to keep that work safe, consistent and
verifiable. Everything is versioned in the repository: `CLAUDE.md`, `docs/` and `.claude/`. These files are in
French, like the rest of the project.

## Who does what

| The author | The assistant |
|---|---|
| chooses what to build, and in which order | proposes a plan, flags bad ideas and unverified assumptions |
| approves the plan before any code | writes the code, the tests and the documentation |
| judges the result in real use, on real sets | runs lint, tests and builds, checks the interface in a browser |
| authorises commits and pushes, one by one or for an announced series of steps; runs destructive operations by hand | proposes a commit message, then waits for approval |

## 1. `CLAUDE.md`: the rules, in under 100 lines

The file is loaded at every session. It is kept short on purpose: a long text is followed poorly. It contains:

- **five hard rules**: never commit or push without explicit approval for that commit; ask before adding a
  dependency, saying what we would do without it; never edit an existing migration; no secrets in code or logs;
  never store audio;
- **a "before doing X, read Y" table**, pointing to the right file in `docs/` instead of copying everything;
- **code conventions**: layers, SQL only in repositories, a one-sentence docstring everywhere, no hard-coded style
  values, no `any` in TypeScript;
- **how to work**: critical and direct feedback, small steps, and "done" only when `make lint` and `make test`
  pass, stating what was not checked.

## 2. `docs/`: the project's memory

A session does not remember the previous one. What must last is written in files the assistant has to read
before acting:

| File | Purpose |
|---|---|
| `architecture.md` | decisions, and **rejected alternatives with their reason**: they are not proposed again without new facts |
| `inventaire.md` | everything that already exists (services, components, mixins): search before creating |
| `pieges.md` | pitfalls already met (Spotify, YouTube, tests, Docker), so they are not paid for twice |
| `feuille-de-route.md` | what is done, planned, and **abandoned** (for example energy, measured as useless) |
| `design.md` | the visual design rules |

Every changed decision or newly found pitfall leads to an update proposed within the same task.

## 3. Hooks: what a rule alone cannot guarantee

Three dependency-free Python scripts, run by Claude Code around every action (`.claude/hooks/`):

- **`guard_migrations.py`** refuses any change to an existing migration, through the editing tools as well as the
  shell (`sed -i`, `>`, `mv`, `rm`);
- **`guard_git.py`** refuses what rewrites or destroys: force push, `reset --hard`, `rebase`, `clean -f`, branch
  deletion, `--amend`. The author runs those commands by hand;
- **`format_file.py`** formats every modified file (ruff for Python, Prettier for the front end).

`settings.json` allows without asking only the risk-free commands: lint, tests, build, `git status`, `git diff` and
`git log`.

## 4. Skills: methods on demand

Method sheets (`.claude/skills/`), some adapted from public MIT-licensed projects, translated and adjusted to the
project's rules:

| Skill | For |
|---|---|
| `tdd` | write the failing test before the code |
| `diagnosing-bugs` | build a reproduction loop before any hypothesis |
| `no-ai-design-slop` | remove visual choices made by reflex |
| `break-ui` | stress a screen with the worst data (very long names, 0 or 500 tracks) |
| `mobile-native` | fix what gives a website away on a phone |
| `review-animations` | judge each animation: useful, duration, reduced motion |
| `grill-me`, `handoff`, `retro` | stress-test a plan, hand over between sessions, review a session |

Skills that commit, push or open pull requests on their own were rejected.

## 5. Check before claiming

- `make lint`, `make test` (pytest and Vitest) and `make build-front` before saying "done"; CI runs them again on
  every push.
- Every interface is looked at in a browser, on desktop and at phone width.
- External APIs (Spotify, Deezer, YouTube) change often: their behaviour is checked in their documentation or with
  a real call, never assumed.
- The development database holds the author's real sets: tests run on a separate one, and wiping the database
  requires approval, after a backup.

## What was refused or corrected

A framework does not replace judgement. Five real cases, with their commit:

- **Track energy, dropped after a measurement** (`58e5ebb`). The idea seemed obvious: sort tracks by energy. Before any
  code, 33 tracks were rated blind, then compared with measurements of the preview. None predicts the rating
  (correlation of 0.07 for the formula fixed in advance). The feature was never written.
- **"Listen to the transition", removed despite a good test** (`b4fd8cf`). In a blind listening test, the tempo-matched
  version made the key easier to judge in 6 cases out of 6. In real use it did not convince: 1,035 lines deleted. A
  good test on 6 pairs does not prove that a feature is useful.
- **The key warning, contradicted by real sets** (`a233ac7`). The rule flagged 73 transitions out of 112 in four of the
  author's sets, 69 of them for the key alone, although they sound good. Only a tempo jump raises a warning now. The
  full rule is used to **search** for a track, no longer to judge a set.
- **The static site, first ruled out, then kept** (`e578a64`). It was refused because it meant rewriting in TypeScript
  the rules written in SQL. A showcase mode with a server was built (`2b29fb9`), then replaced: SQL computes every
  transition in advance, and there is no server left to pay for or watch.
- **A mistake by the assistant that slipped past the tests** (same commit, `e578a64`). While removing that server, it
  deleted a method still in use: the first Spotify login of a new user crashed. No test covered that case, and the
  author already had an account. Found while preparing a trial on a new database, fixed with a test (`9887514`). The
  lesson: "all tests pass" says nothing about what no test looks at.

## What came out of it

- No migration edited after the fact, no secret in the history (audited before publishing).
- Decisions that hold from one session to the next: rejected ideas do not come back.
- An accepted limit: a hook only blocks what it can recognise. A plain commit is not blocked; rule no. 1 remains
  an instruction, followed because it is written at the top of the file.
