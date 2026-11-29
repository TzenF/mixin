---
name: diagnosing-bugs
description: Méthode de diagnostic pour les bugs difficiles et les régressions de performance. À utiliser quand on dit « diagnostique », « débogue ça », ou qu'on signale quelque chose de cassé, qui plante, échoue ou rame.
---

<!-- Adapté de mattpocock/skills (licence MIT, voir ../LICENSE-mattpocock-skills) : traduit, et ajusté aux règles du CLAUDE.md. -->

# Diagnostiquer un bug

Une discipline pour les bugs difficiles. Ne sauter une phase que pour une raison dite explicitement.

Avant d'explorer le code, relire dans le `CLAUDE.md` l'inventaire, les décisions et surtout les **pièges connus**
de la zone touchée : beaucoup de bugs y sont déjà décrits.

## Masquer les secrets

Cette méthode fait montrer des commandes, des sorties et des captures. **Masquer chaque secret d'abord** :
écrire `<MASQUÉ>` à sa place (jetons Spotify, `TOKEN_ENCRYPTION_KEY`, cookie de session, URL signée Deezer).
Construire les boucles avec des variables d'environnement, pour que le secret reste dans l'environnement et pas
dans ce qu'on affiche. Ne jamais lire `.env` pour l'afficher.

Si la sortie masquée ne suffit pas, le dire et demander à l'autrice.

## Phase 1 : construire une boucle de retour

**C'est le cœur de la méthode.** Avec un signal réussi / échoué **serré** (qui passe au rouge sur *ce* bug), on
trouve la cause ; sans lui, lire le code ne sauvera pas. Y mettre un effort disproportionné.

### Façons d'en construire une, à peu près dans cet ordre

1. **Un test qui échoue**, à la couture qui atteint le bug : unitaire, intégration (`pytest`), composant (`vitest`).
2. **Un `curl`** contre l'API de dev (`http://127.0.0.1:8000`), ou une requête SQL via `make psql`.
3. **Une commande** avec une entrée fixe, sortie comparée à une sortie connue.
4. **Rejouer une trace** : une réponse Spotify ou Deezer enregistrée (masquée), rejouée dans le chemin de code.
5. **Un banc d'essai jetable** : un sous-ensemble minimal (un service, dépendances simulées), dans le dossier
   temporaire de la session, jamais dans le projet.
6. **Boucle aléatoire** : pour un « parfois faux », 1 000 entrées au hasard.
7. **Bissection** : si le bug est apparu entre deux états connus, automatiser la vérification pour
   `git bisect run`. **Demander l'accord avant** : `git bisect` change les fichiers du dossier de travail, et il
   doit être propre (rien de non commité).
8. **Différentiel** : même entrée dans l'ancienne et la nouvelle version (ou deux réglages), comparer.
9. **Script avec l'autrice dans la boucle** : en dernier recours, et **c'est le seul moyen pour le navigateur**
   (aucun navigateur sur la machine de dev, pas de Playwright). Guider l'autrice avec
   `scripts/hitl-loop.template.sh` (copié dans le dossier temporaire, puis adapté) pour garder une boucle
   structurée ; ses réponses reviennent dans la sortie.

### Resserrer la boucle

- Plus rapide ? (un seul test : `docker compose exec api pytest -q tests/x.py::test_y`)
- Signal plus net ? (vérifier le symptôme précis, pas « ça n'a pas planté »)
- Plus déterministe ? (figer le temps, fixer la graine, isoler les données du test)

Une boucle de 30 s instable vaut à peine mieux que rien ; une boucle de 2 s déterministe est une arme.

### Bugs non déterministes

Le but n'est pas une reproduction parfaite mais un **taux de reproduction plus élevé** : répéter 100 fois,
paralléliser, ajouter de la charge, des pauses. Penser aux pièges connus : verrous et `DeadlockDetected`
(synchronisations de l'Explorer), file arq (`_job_id`, `keep_result`), URL Deezer expirée au bout de 15 min.

### Quand c'est vraiment impossible

S'arrêter et le dire. Lister ce qui a été essayé. Demander à l'autrice : (a) l'accès à ce qui reproduit le bug,
(b) une capture masquée (journal, onglet réseau du navigateur, enregistrement d'écran avec l'heure), ou (c)
l'accord pour ajouter des traces temporaires. **Ne pas** passer aux hypothèses sans boucle.

### Fin de la phase : une boucle serrée qui peut passer au rouge

Une **seule commande**, déjà lancée au moins une fois (montrer l'appel et sa sortie, masquée), qui est :

- [ ] **capable de rouge** : elle passe par le vrai chemin du bug et vérifie **le symptôme exact décrit** ;
- [ ] **déterministe** : même verdict à chaque fois ;
- [ ] **rapide** : des secondes, pas des minutes ;
- [ ] **lançable sans aide** (sauf le script avec l'autrice dans la boucle).

Se surprendre à lire le code pour bâtir une théorie avant que cette commande existe : **s'arrêter**.

## Phase 2 : reproduire et réduire

Lancer la boucle, la voir passer au rouge. Vérifier :

- [ ] c'est **le** symptôme décrit par l'autrice, pas un autre bug voisin ;
- [ ] il se reproduit d'une fois à l'autre (ou à un taux suffisant) ;
- [ ] le symptôme exact est noté (message, mauvaise valeur, durée) pour vérifier la correction plus tard.

Puis **réduire** : retirer entrées, données, étapes, réglages **un par un**, relancer après chaque retrait, ne
garder que ce qui est nécessaire. Fini quand retirer n'importe quel élément fait passer au vert.

## Phase 3 : hypothèses

**3 à 5 hypothèses classées** avant d'en tester une. Chacune **réfutable** :

> « Si X est la cause, alors changer Y fera disparaître le bug / changer Z l'aggravera. »

Sans prédiction, ce n'est pas une hypothèse : l'écarter ou la préciser. **Montrer la liste à l'autrice avant de
tester** : elle sait souvent ce qui a changé récemment ou ce qui est déjà exclu. Si elle ne répond pas, continuer
avec son propre classement.

## Phase 4 : instrumenter

Chaque sonde correspond à une prédiction de la phase 3. **Un seul changement à la fois.**

1. Inspection interactive si possible (`docker compose exec api python`, `make psql`, `EXPLAIN ANALYZE`).
2. Des traces ciblées aux frontières qui départagent les hypothèses.
3. Jamais « tout tracer puis chercher ».

**Préfixer chaque trace de débogage** d'un identifiant unique, par exemple `[DEBUG-a4f2]` : un seul `grep` pour
tout retirer. Aucune trace ne doit écrire de secret (règle n° 4) ni d'audio (règle n° 5).

**Performance** : les traces trompent. Mesurer d'abord une référence (durée, `EXPLAIN ANALYZE`, nombre de
morceaux et d'enchaînements, comme les mesures notées dans la feuille de route), puis chercher. Mesurer avant de
corriger.

## Phase 5 : corriger et test de non-régression

Écrire le test de non-régression **avant la correction**, s'il existe une **bonne couture** : une où le test
reproduit le vrai schéma du bug tel qu'il se produit à l'appel. Si la seule couture disponible est trop superficielle,
un test là donnerait une fausse assurance : **c'est en soi un résultat**, à signaler.

S'il y a une bonne couture :

1. transformer la reproduction réduite en test qui échoue ;
2. le voir échouer ;
3. corriger ;
4. le voir passer ;
5. relancer la boucle de la phase 1 sur le scénario d'origine (non réduit).

## Phase 6 : nettoyage

Obligatoire avant de dire « c'est fini » :

- [ ] la reproduction d'origine ne reproduit plus (relancer la boucle) ;
- [ ] le test de non-régression passe (ou l'absence de couture est notée) ;
- [ ] toutes les traces `[DEBUG-…]` retirées (`grep` du préfixe) ;
- [ ] bancs d'essai jetables supprimés ;
- [ ] `make lint` et `make test` passent ;
- [ ] **proposer** un message de commit (sans commiter) qui donne l'hypothèse qui était la bonne ;
- [ ] si le bug révèle un nouveau piège : **proposer** de l'ajouter aux « Pièges connus » du `CLAUDE.md`.
