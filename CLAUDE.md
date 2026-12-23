# CLAUDE.md

**Mixin** : plateforme web d'aide à la préparation de sets DJ : suggestions de morceaux compatibles (BPM + tonalité
Camelot), playlists exportées vers Spotify, analyse audio maison.
Projet personnel et de portfolio, développé seule, 15–20 h/semaine. L'autrice est aussi la première utilisatrice.

## Règles absolues

1. **Ne jamais faire `git commit` ni `git push` sans autorisation explicite pour ce commit précis.**
   Même chose pour tout ce qui réécrit ou détruit l'historique ou des fichiers (`reset --hard`, `rebase`,
   `push --force`, suppression de branche, `checkout -- .`). À la fin d'une tâche : résumer les changements et
   **proposer** un message de commit, puis attendre.
2. **Demander avant d'ajouter une dépendance** (pip, npm, image Docker) : dire pourquoi, et ce qu'on ferait sans.
3. **Ne jamais modifier une migration existante** dans `db/migrations/` : ajouter un fichier numéroté.
4. **Aucun secret** dans le code, les logs ou les commits (jetons, Client ID, mots de passe) : `.env` uniquement.
5. **Ne jamais stocker d'audio** : les extraits sont analysés puis supprimés ; on garde seulement les chiffres.

## À lire avant d'agir

Ces fichiers ne sont pas chargés d'office : **ouvrir ceux qui concernent la tâche avant d'écrire du code ou de
proposer un plan**, et les suivre comme ce fichier.

| Avant de… | Lire |
|---|---|
| créer une fonction, un service, une route, un composant ou un style | `docs/inventaire.md` (y faire un `grep` du besoin) |
| toucher à une page, un composant ou du SCSS | `docs/design.md` |
| toucher au schéma, au SQL, à la règle d'enchaînement, aux couches, ou proposer une technologie | `docs/architecture.md` |
| toucher à Spotify, Deezer, l'écoute, l'analyse, le worker, les tests ou Docker ; chercher un bug | `docs/pieges.md` (la section concernée) |
| proposer, planifier ou commencer une fonctionnalité | `docs/feuille-de-route.md` (dont les idées **écartées**) |
| modifier la CI, un hook, une skill ; lancer une commande inhabituelle | `docs/outillage.md` |
| déployer, coder les comptes, les quotas ou la sécurité | `docs/mise-en-ligne.md` |
| reparler des tests de faisabilité (BPM, tonalité, Tidal, énergie) | `spikes/README.md` |

## Façon de travailler

- Répondre en **français**. Code, commentaires, docstrings, messages d'erreur visibles et commits en français ;
  identifiants (variables, fonctions, tables) en anglais.
- Donner un avis **critique et direct** : signaler les mauvaises idées, les hypothèses non vérifiées, les limites.
  Ne pas valider une proposition juste pour aller dans le sens de la demande.
- **Vérifier avant d'affirmer** dès que ça touche une API externe (Spotify, Deezer…) : elles changent souvent.
- Petits pas : une fonctionnalité à la fois, testée, avant la suivante. Pas d'abstraction « pour plus tard ».
- Avant de dire « c'est fini » : `make lint` et `make test` passent. Dire clairement ce qui **n'a pas** été vérifié.
- Décision changée, nouveau piège, élément réutilisable ajouté : **proposer** la mise à jour du fichier concerné de
  `docs/` dans la même tâche. Ce fichier-ci reste **sous 100 lignes** : le détail va dans `docs/`.

## Conventions de code

- **Docstrings** : chaque fonction, méthode, classe et `computed` en a une, d'une phrase simple qui dit *ce qu'elle
  fait* (pas comment). Python `"""…"""` (ruff D101–D103 pour le public ; les privées `_nom` aussi, par convention ;
  sauf les `test_*`, dont le nom suffit). TypeScript `/** … */`, fonctions exportées comprises.
- **Réutiliser l'existant** : chercher avant de créer, étendre plutôt que dupliquer. Un motif écrit deux fois est
  factorisé. Ne pas recoder en Python ce que fait une fonction SQL (`effective_features`, `suggest_tracks`), ni l'inverse.
- **Python** : annotations de type partout, modèles Pydantic pour les entrées/sorties de l'API. Dépendances
  `api → services → domain ← adapters` : le domaine n'importe jamais un adaptateur.
- **SQL uniquement dans `app/adapters/`** : routes, services et worker appellent un dépôt, jamais `db.fetch_*`.
  Paramètres nommés (`%(x)s`), castés quand ils vont vers une fonction SQL (`%(x)s::uuid`).
- **Angular** : composants standalone, `signal` / `computed`, `inject()`, `@if` / `@for`. **Pas de `any` ni de
  `$any`** : typer, ou dériver un `computed` du bon type. Une page = un dossier de `features/`, chargé à la demande
  dans `app.routes.ts`. Appels HTTP uniquement via les services de `core/api/`, toujours vers `/api/…` (proxy de dev).
  Les éléments testés portent un `data-testid`. Chaque composant a son `.spec.ts`.
- **Styles** : aucune valeur en dur (`#fff`, `12px`…), tout vient de `_tokens.scss` et `_mixins.scss`
  (`web/src/styles/`) ; 4 ko de style maximum par composant.

## Commandes

```bash
make up          # construit et démarre tout : front http://localhost:4200, API :8000/docs
make test        # tests back (pytest) + front (vitest) ; séparément : make test-back, make test-front
make lint        # back : ruff (dont docstrings) ; front : ESLint et Prettier
make build-front # build de production du front (vérifie les budgets)
make build-demo  # build de la démo publiée (pages publiques, aperçus de lien)
make logs | make down | make psql | make backup | make restore FILE=…
```

Un seul test back : `docker compose exec api pytest -q tests/test_api.py::test_suggestions`.
**`make reset-db` et `make restore` remplacent toutes les données** : jamais sans accord.

## Pièges de tous les jours (les autres : `docs/pieges.md`)

- Front sur `http://localhost:4200`, **jamais `127.0.0.1`** (YouTube y bloque la musique) ; seul le retour de
  Spotify passe par `127.0.0.1`.
- La base de dev contient les **vrais sets de l'autrice** : ne rien y modifier sans accord, `make backup` avant une
  migration. Les tests ont la leur (`dj_test`) ; chacun ne touche que ses propres lignes.
- Toute écriture des morceaux d'une playlist passe par `PlaylistEditor` et `save_undo`, sinon « Annuler » défait trop.
- Nouvelle migration : idempotente, à appliquer soi-même sur la base de dev (commande dans `docs/architecture.md`).
- Champ ou route de l'API changés : `make api-shapes`, sinon la CI refuse (la démo est comparée à l'API).
- Ports publiés sur `127.0.0.1` uniquement : ne jamais les ouvrir au réseau.
