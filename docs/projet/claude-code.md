# Travailler avec Claude Code : le cadre du projet

*English version: [claude-code.md](en/claude-code.md)*

Mixin a été codé avec **Claude Code**, l'assistant de programmation d'Anthropic, qui lit le dépôt, lance des
commandes et modifie les fichiers. Ce document décrit le cadre (le « harness ») mis en place pour que ce travail
reste sûr, cohérent et vérifiable. Tout est versionné dans le dépôt : `CLAUDE.md`, `docs/` et `.claude/`.

## Partage des rôles

| L'auteur | L'assistant |
|---|---|
| choisit quoi construire, et dans quel ordre | propose un plan, signale les mauvaises idées et les hypothèses non vérifiées |
| valide le plan avant le code | écrit le code, les tests et la documentation |
| juge le résultat à l'usage, sur ses vrais sets | lance lint, tests et builds, vérifie l'interface dans un navigateur |
| autorise chaque commit, lance à la main les pushes et les opérations destructives | propose un message de commit, puis attend |

## 1. `CLAUDE.md` : les règles, en moins de 100 lignes

Le fichier est chargé à chaque session. Il reste court exprès : un texte long est mal suivi. Il contient :

- **cinq règles absolues** : jamais de commit ni de push sans accord explicite pour ce commit ; demander avant
  d'ajouter une dépendance, en disant ce qu'on ferait sans ; ne jamais modifier une migration existante ; aucun
  secret dans le code ni les logs ; ne jamais stocker d'audio ;
- **une table « avant de faire X, lire Y »**, qui renvoie vers le bon fichier de `docs/` au lieu de tout recopier ;
- **les conventions de code** : couches, SQL seulement dans les dépôts, une docstring d'une phrase partout, aucune
  valeur de style en dur, pas de `any` en TypeScript ;
- **la façon de travailler** : avis critique et direct, petits pas, et « fini » seulement quand `make lint` et
  `make test` passent, en disant ce qui n'a pas été vérifié.

## 2. `docs/` : la mémoire du projet

Une session ne se souvient pas de la précédente. Ce qui doit durer est écrit dans des fichiers que l'assistant
doit lire avant d'agir :

| Fichier | Rôle |
|---|---|
| `architecture.md` | décisions, et **alternatives écartées avec leur raison** : elles ne sont pas reproposées sans élément nouveau |
| `inventaire.md` | tout ce qui existe déjà (services, composants, mixins) : on cherche avant de créer |
| `pieges.md` | les pièges déjà rencontrés (Spotify, YouTube, tests, Docker), pour ne pas les payer deux fois |
| `feuille-de-route.md` | ce qui est fait, prévu, et **abandonné** (par exemple l'énergie, mesurée inutile) |
| `design.md` | la charte graphique |

Chaque décision changée ou piège découvert donne lieu à une mise à jour proposée dans la même tâche.

## 3. Hooks : ce qu'une consigne ne suffit pas à garantir

Trois scripts Python sans dépendance, lancés par Claude Code autour de chaque action (`.claude/hooks/`) :

- **`guard_migrations.py`** refuse toute modification d'une migration existante, par les outils d'édition comme
  par le shell (`sed -i`, `>`, `mv`, `rm`) ;
- **`guard_git.py`** refuse ce qui réécrit ou détruit : push forcé, `reset --hard`, `rebase`, `clean -f`,
  suppression de branche, `--amend`. L'auteur lance ces commandes à la main ;
- **`format_file.py`** formate chaque fichier modifié (ruff pour le Python, Prettier pour le front).

`settings.json` autorise sans demande les seules commandes sans risque : lint, tests, build, `git status`,
`git diff` et `git log`.

## 4. Skills : des méthodes à la demande

Des fiches de méthode (`.claude/skills/`), certaines adaptées de projets publics sous licence MIT, traduites et
ajustées aux règles du projet :

| Skill | Pour |
|---|---|
| `tdd` | écrire le test qui échoue avant le code |
| `diagnosing-bugs` | construire une boucle de reproduction avant toute hypothèse |
| `no-ai-design-slop` | retirer les choix visuels faits par réflexe |
| `break-ui` | éprouver un écran avec les pires données (noms très longs, 0 ou 500 morceaux) |
| `mobile-native` | corriger ce qui trahit un site web sur un téléphone |
| `review-animations` | juger chaque animation : utile, durée, mouvement réduit |
| `grill-me`, `handoff`, `retro` | éprouver un plan, passer le relais entre deux sessions, faire le bilan |

Ont été écartées celles qui commitent, poussent ou ouvrent des pull requests seules.

## 5. Vérifier avant d'affirmer

- `make lint`, `make test` (pytest et Vitest) et `make build-front` avant de dire « fini » ; la CI les rejoue à
  chaque push.
- Toute interface est regardée dans un navigateur, sur ordinateur et en largeur de téléphone.
- Les API externes (Spotify, Deezer, YouTube) changent souvent : leur comportement est vérifié dans leur
  documentation ou par un appel réel, jamais supposé.
- La base de développement contient les vrais sets de l'auteur : les tests ont la leur, à part,
  et l'effacement de la base demande un accord, après une sauvegarde.

## Ce que ça a donné

- Aucune migration modifiée après coup, aucun secret dans l'historique (audit fait avant publication).
- Des décisions qui tiennent d'une session à l'autre : les idées écartées ne reviennent pas.
- Une limite assumée : un hook bloque seulement ce qu'il sait reconnaître. Le commit simple n'est pas bloqué ;
  la règle n° 1 reste une consigne, respectée parce qu'elle est écrite en tête du fichier.
