# Commandes, CI et outillage Claude Code

> À lire pour lancer une commande inhabituelle, modifier la CI, un hook ou une skill.

Tout tourne dans Docker. Sous Linux (Chromebook / Crostini), **`DOCKER_BUILDKIT=0` est obligatoire** : le
Makefile l'exporte. Pas sur macOS : le worker y serait construit en ARM, sans Essentia.

```bash
make up          # construit et démarre tout — front http://localhost:4200, API :8000/docs
make test        # tests back (pytest) + front (vitest)
make lint        # back : ruff (dont docstrings) ; front : ESLint et Prettier (make lint-back, make lint-front)
make audit       # failles connues des dépendances publiées avec le front
make test-worker # Essentia sur un son fabriqué, dans l'image du worker ; hors CI, à lancer si l'analyse change
make ratings-check # mes notes d'enchaînements face au score de la règle (lecture seule ; peu parlant sous 30 notes)
make seed-dev    # compte d'essai (set de la démo) dans une base neuve ; bouton de connexion avec DEV_LOGIN=true
make api-shapes  # réponses de l'API pour le test de la démo ; make check-api-shapes vérifie qu'elles sont à jour
make logs | make down | make psql
make backup      # sauvegarde la base dans sauvegardes/ (hors de git)
make restore FILE=sauvegardes/….dump  # sauvegarde l'actuelle, puis la remplace par ce fichier
make reset-db    # sauvegarde, puis efface la base et rejoue les migrations
make analyze-pending  # met en file d'analyse les morceaux restés « pending » (sans doublon)
make analyze-beats    # réanalyse les morceaux analysés sans leurs temps (migration 011)
make build-front      # build de production du front (vérifie les budgets, dont 4 ko de style par composant)
```

Sauvegardes : `restore` et `reset-db` demandent de taper « oui » et sauvegardent d'abord. Le fichier contient les vraies
données (jetons Spotify chiffrés compris) : ne pas le partager. `sauvegardes/` est sur le même disque que la base ; pour
survivre à une panne du disque, `make backup BACKUP_DIR=/Volumes/…`. Rien n'est automatique ni effacé tout seul.
Pour relire les jetons après une restauration, il faut la même `TOKEN_ENCRYPTION_KEY` (dans `.env`, pas sauvegardée).

CI : `.github/workflows/ci.yml` (push sur `dev` / `main`, pull requests) démarre `db redis api web` (sans le
worker : Essentia inutile aux tests) puis `make lint`, `test-back`, `audit`, `check-api-shapes`, `test-front`,
`build-front`, `build-demo`, avec `EXEC_FLAGS="-T -e REQUIRE_SERVICES=1"`. Pour rejouer en local : `make test-back EXEC_FLAGS="-T -e REQUIRE_SERVICES=1"`.

Démo en ligne : `.github/workflows/pages.yml`, après une CI verte sur `main` (ou à la main) : `npm run build:demo`
(aussi `make build-demo`, vérifié par la CI), puis publication sur GitHub Pages. Cette commande construit la démo sous
`/mixin/`, puis `web/scripts/share-pages.mjs` écrit une page par adresse publique, avec son titre et son aperçu de lien,
et `404.html` pour les autres. **Dépôt renommé** : changer `SITE` dans ce script et `--base-href` dans `package.json`.
Image d'aperçu (`web/public/demo/partage.jpg`, 1200 × 630) : capture de l'accueil de la démo, à refaire s'il change.
Données : `make showcase-static` (à relancer et commiter quand `set.json` ou la règle SQL change). Voir la démo
en local : `docker compose exec web npx ng serve --configuration demo` (ou « Essayer la démo » dans l'appli).

Un test backend seul : `docker compose exec api pytest -q tests/test_api.py::test_suggestions`

Outillage Claude Code (`.claude/`, versionné) :
- `settings.json` : `make lint` / `test*` / `build-front` et `git status|diff|log` autorisés sans demande.
- Hooks (`.claude/hooks/`, Python sans dépendance) : `guard_migrations.py` refuse de modifier une migration
  existante (outils d'édition et `sed -i`, `>`, `mv`, `rm`… dans le shell) ; `guard_git.py` refuse push forcé,
  `reset --hard`, `rebase`, `checkout -- / .`, `restore`, `clean -f`, suppression de branche ou de stash,
  `--amend` (l'autrice lance elle-même ces commandes, préfixe `!`) ; `format_file.py` formate le fichier modifié
  (ruff dans `api`, Prettier dans `web`), sans effet si les conteneurs sont arrêtés. Commit et push simples ne sont
  pas bloqués : la règle n° 1 reste une consigne. Un message de commit qui cite une commande interdite est refusé.
- Skills (`.claude/skills/`, adaptées de `mattpocock/skills`, MIT, traduites, ajustées au `CLAUDE.md` ; recopiées et
  relues, **pas le plugin** qui se met à jour seul) : `tdd`, `diagnosing-bugs`, `/grill-me`, `/handoff`.
  Ajoutées le 12/12/2026, réécrites pour Mixin : `no-ai-design-slop` (clichés visuels ; `MengTo/Skills`, MIT),
  `break-ui` (pires données), `mobile-native` (tactile), `/review-animations` (`emilkowalski/skills`, MIT),
  `/retro` (bilan de session, allège aussi le `CLAUDE.md` ; `mattpocock/skills`). Avec `/` : lancées par l'autrice seulement.
  Écartées le 12/12/2026 : styles tout faits, 3D et vidéo (contraires à la charte ou hors sujet), skills liées à React,
  `fix-layout-shift` (demande Playwright).
  Écartées (29/11/2026) : celles qui commitent (`implement`, `prototype`), font branches / PR / push
  (`implement-spec`, `wayfinder`), écrivent dans un gestionnaire de tickets (`to-spec`, `to-tickets`, `triage`),
  doublonnent `/code-review` ou les tableaux de décisions de `docs/` (`domain-modeling`, `grill-with-docs`).

## Vidéo de présentation (`tools/video/`)

Script à part (son propre `package.json`, hors CI) qui filme la **version locale** avec Playwright et assemble le
MP4 avec ffmpeg. Prérequis sur la machine : `brew install node ffmpeg`, puis dans `tools/video/` :
`npm ci && npx playwright install chromium`.

- `node login.mjs` : ouvre une fenêtre, l'auteur s'y connecte ; la session va dans `tools/video/.auth/` (ignoré
  par git, c'est un jeton). À refaire quand la session expire.
- `node record.mjs fr` puis `node record.mjs en` : environ 1 min chacun ; vidéos dans `tools/video/out/`, à copier
  dans `web/public/demo/` (moins de 10 Mo chacune).
- Le script **duplique** le set « pop-dance/house gp », filme sur la copie, puis la **supprime** (même en cas
  d'erreur) : les vrais sets ne changent pas. Vérifier après coup qu'il ne reste qu'un set de ce nom.
- Textes à l'écran : `texts.mjs`. En cas d'échec, capture dans `out/erreur.png`.
- Relire la vidéo avant de la publier : `ffmpeg -i out/mixin-fr.mp4 -vf "fps=1/2,scale=640:-1,tile=4x2" planche%02d.png`.
