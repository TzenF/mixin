# Mixin : fiche projet

*English version: [project-sheet.md](en/project-sheet.md)*

**Démo en ligne : https://tzenf.github.io/mixin/** · **Code : https://github.com/TzenF/mixin**

## En bref

Mixin aide à préparer un set DJ : pour chaque morceau, il propose les titres qui s'enchaînent le mieux selon le
tempo (BPM) et la tonalité (roue de Camelot), et montre la qualité de chaque transition d'un set.

| | |
|---|---|
| Période | octobre à décembre 2026, 15 à 20 h par semaine |
| Équipe | une personne : conception, développement, tests, design |
| Pile | Angular 22, Python 3.13 / FastAPI, PostgreSQL, Redis, Essentia, Docker |
| Contrôles | tests back et front, lint et build à chaque push (CI) |

## Contexte

Préparer un set, c'est chercher un ordre où chaque morceau s'enchaîne avec le suivant sans rupture de tempo ni de
tonalité. Les outils existants (comme Mixgraph) donnent des chiffres par morceau, mais pas de vue d'ensemble
du set, et les tonalités publiées en ligne ne sont pas toujours justes (un exemple dans
`spikes/README.md`). L'auteur du projet est DJ et s'en sert pour ses propres sets : chaque fonction a été jugée à
l'usage.

## Rôle

Tout le projet, de l'idée à la mise en ligne :

- **produit** : besoins, priorités, idées écartées avec leur raison (`docs/feuille-de-route.md`) ;
- **faisabilité** : cinq tests mesurés avant de coder (`spikes/README.md`), qui ont décidé de la source audio
  et de l'abandon de deux pistes ;
- **architecture et code** : base de données, API, worker d'analyse, interface ;
- **design** : charte graphique sombre, une couleur par tonalité (`docs/design.md`) ;
- **outillage** : CI, démo publiée automatiquement, et un cadre de travail pour l'assistant de code Claude Code
  (voir plus bas).

## Choix techniques

| Choix | Raison |
|---|---|
| Règle d'enchaînement **en SQL** (`transition`, `transition_score`) | Un seul endroit où elle est écrite ; l'API, les suggestions et la démo l'appellent toutes |
| BPM et tonalité : **une ligne par source**, jamais écrasée | La valeur affichée est choisie à la lecture : correction perso, puis correction commune, puis mesure |
| **Essentia** sur l'extrait Deezer de 30 s, retrouvé par ISRC | Meilleur résultat mesuré : sur 9 morceaux vérifiés, tonique juste 9 fois et tonalité complète (majeur ou mineur compris) confirmée 6 fois ; le service concurrent couvrait 59 % des morceaux |
| **Audio jamais stocké** | L'extrait est analysé puis supprimé : seuls les chiffres restent |
| Couches `api → services → domain ← adapters` | `domain` se teste sans base ni réseau, la règle en SQL sur une vraie base PostgreSQL ; `services` appelle directement les `adapters`, sans interface tant qu'il n'y en a qu'un par besoin |
| Angular en signals, composants standalone | Choix d'apprentissage ; structure stricte |
| Tâches longues dans **Redis + arq** | Une analyse dure plusieurs secondes : hors de la requête HTTP |

## La difficulté réglée : une démo en ligne fidèle, sans serveur

**Le problème.** Un projet de portfolio doit pouvoir s'essayer en un clic. Or l'application complète a besoin
d'un serveur, d'une base et d'un worker. Surtout, une vérification des conditions d'utilisation (décembre 2026) a
montré que Deezer, Spotify et Tidal **interdisent d'analyser leur contenu** : l'analyse audio ne peut pas être
mise en ligne, quel que soit l'hébergeur.

**La solution.**

- Le tempo et la tonalité ont été relevés sur les fichiers audio de l'auteur, pas sur un service de streaming.
- Les enchaînements entre les 75 morceaux sont **précalculés par les mêmes fonctions SQL** que l'application
  (`make showcase-static`), pour six tolérances de BPM. Le navigateur ne recalcule jamais la règle : les valeurs
  des enchaînements ne peuvent pas diverger de celles de l'application.
- Un faux serveur dans le navigateur répond aux appels de l'API ; un test compare chacune de ses réponses à celles
  de la vraie API, champ par champ. Le même code Angular tourne en local et en
  ligne ; les modifications restent dans l'onglet.
- Ce qui ne peut pas être en ligne reste visible, grisé, avec sa vraie raison, et l'Explorer et l'import Spotify
  ont une page d'aperçu avec une capture réelle.

**Le résultat.** Un site statique sur GitHub Pages (127 ko de données compressées), publié automatiquement après
chaque CI verte sur `main`, sans coût ni serveur à surveiller.

## Résultat concret

- **Démo en ligne** : un vrai set, modifiable librement, sans compte.
- **Dépôt propre** : README, licence MIT, documentation des décisions dans `docs/`, historique sans secret
  (audit fait avant publication), CI verte.
- **Usage réel** : l'application sert à préparer les sets de l'auteur. Une mesure sur quatre de ses sets a
  d'ailleurs changé la règle d'affichage : le choix se fait au tempo (92 à 97 % des enchaînements dans la tolérance),
  pas à la tonalité.

Documents liés : [cahier des charges et diagrammes](cahier-des-charges.md) ·
[travailler avec Claude Code](claude-code.md) · [les détails soignés](details.md).

## Travailler avec Claude Code

Le code a été écrit avec **Claude Code**, l'assistant de programmation d'Anthropic. L'auteur décide de ce qui
est construit, valide chaque plan, vérifie le résultat et autorise chaque commit. Ce qui rend ce travail fiable,
c'est le cadre conçu autour de l'assistant :

- un **`CLAUDE.md`** de moins de 100 lignes : cinq règles absolues (pas de commit sans accord, pas de dépendance
  sans demander, migrations jamais modifiées, aucun secret, aucun audio stocké) et une table « avant de faire X,
  lire Y » vers `docs/` ;
- **`docs/` comme mémoire** : décisions et alternatives écartées, pièges rencontrés, inventaire de l'existant pour
  ne rien recoder deux fois ;
- **trois hooks** qui bloquent ce qu'une consigne ne suffit pas à garantir : modifier une migration, réécrire
  l'historique git, oublier de formater ;
- des **skills** adaptées au projet : test d'abord, diagnostic de bug, chasse aux clichés visuels ;
- une règle de vérification : `make lint` et `make test` avant de dire « fini », et un contrôle dans le navigateur
  pour toute interface.

Le détail : [claude-code.md](claude-code.md).
