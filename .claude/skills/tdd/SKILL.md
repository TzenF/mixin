---
name: tdd
description: Développement piloté par les tests (rouge → vert). À utiliser pour construire une fonctionnalité ou corriger un bug en écrivant le test d'abord, ou quand on parle de « red-green-refactor » ou de tests d'intégration.
---

<!-- Adapté de mattpocock/skills (licence MIT, voir ../LICENSE-mattpocock-skills) : traduit, et ajusté aux règles du CLAUDE.md. -->

# Développement piloté par les tests

Le TDD, c'est la boucle rouge → vert. Cette skill est la référence qui fait produire à cette boucle des tests qui
valent d'être gardés : ce qu'est un bon test, où le placer, les pièges, les règles de la boucle. Chaque section
s'applique à chaque tour : la consulter avant et pendant la boucle, pas après.

Avant d'explorer le code, relire `docs/inventaire.md`, `docs/architecture.md` et `docs/pieges.md` pour la
zone touchée : les noms de tests reprennent le vocabulaire du domaine (enchaînement, pont, Camelot…).

## Ce qu'est un bon test

Un test vérifie un **comportement** par une interface publique, pas un détail d'implémentation. Le code peut
changer entièrement ; le test, non. Un bon test se lit comme une spécification (« un enchaînement refusé propose
un pont ») et survit aux remaniements parce qu'il ignore la structure interne.

Exemples : [tests.md](tests.md). Quand simuler : [mocking.md](mocking.md).

## Les coutures : où vont les tests

Une **couture** est la frontière publique où l'on teste : l'interface où l'on observe le comportement sans entrer
dedans. Ici, typiquement : une route FastAPI (`logged_in_client`), un service, une fonction pure de `domain/`, une
fonction SQL via son dépôt, un composant Angular par son DOM (`data-testid`).

**Ne tester qu'aux coutures convenues.** Avant d'écrire un test, lister les coutures visées et les faire valider
par l'autrice (cohérent avec « plan validé avant de coder »). Pour chacune, une ligne : ce qu'elle attrape, ce
qu'elle laisse passer. On ne peut pas tout tester : se mettre d'accord d'abord, c'est mettre l'effort sur les
chemins critiques et la logique difficile plutôt que sur chaque cas limite.

## Pièges

- **Couplé à l'implémentation** : simule des collaborateurs internes, teste des fonctions privées, ou vérifie par
  un chemin détourné (lire la base au lieu de passer par l'interface). Signe : le test casse quand on remanie sans
  changer le comportement.
- **Tautologique** : la valeur attendue est recalculée comme le fait le code (`expect(add(a, b)).toBe(a + b)`),
  donc le test passe par construction. La valeur attendue vient d'une source indépendante : un littéral connu, un
  exemple calculé à la main, la règle écrite dans `docs/architecture.md`.
- **Tranches horizontales** : tous les tests d'abord, puis tout le code. On teste alors un comportement
  *imaginé*. Travailler en **tranches verticales** : un test → le code qui le fait passer → recommencer, chaque
  test tenant compte de ce que le tour précédent a appris.

## Pièges propres au projet (les autres : `docs/pieges.md`)

- Les tests PostgreSQL tournent sur la base de dev **et** sur une base vide en CI : ne vérifier que **ses
  propres lignes** (ses ID, son `test_prefix`), jamais le résultat entier, et ne pas dépendre de données
  existantes.
- `client` et `logged_in_client` sont le même objet : un test de 401 ne demande que `client`.
- `expect((a, b))` ne vérifie que `b` : comparer un tableau.
- La règle d'enchaînement n'est écrite qu'en SQL (`transition`) : la tester par la base, pas la recopier en Python
  ou en TypeScript dans le test.
- Pas de `any` dans les specs ; chaque composant a son `.spec.ts`.

## Règles de la boucle

- **Rouge avant vert.** Écrire le test qui échoue, le **voir échouer**, puis juste assez de code pour le faire
  passer. Pas de fonctionnalité anticipée.
- **Une tranche à la fois.** Une couture, un test, une implémentation minimale par tour.
- **Le remaniement ne fait pas partie de la boucle.** Il vient à la relecture (`/simplify`, `/code-review`).
- Avant de dire « c'est fini » : `make lint` et `make test` passent. Ne jamais commiter : proposer un message.
