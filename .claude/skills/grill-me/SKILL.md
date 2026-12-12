---
name: grill-me
description: Interrogatoire serré pour éprouver un plan, une décision ou une idée jusqu'à ce que tout soit tranché.
disable-model-invocation: true
---

<!-- Adapté de mattpocock/skills (grill-me + grilling, licence MIT, voir ../LICENSE-mattpocock-skills) : traduit et fusionné. -->

Interroger l'autrice sans relâche jusqu'à une compréhension partagée. Organiser cela en **arbre de décisions** :
chaque décision se ramifie en celles qui en dépendent.

Avant la première question, relire dans `docs/architecture.md` et `docs/feuille-de-route.md` les décisions et les
alternatives écartées du sujet : ne pas
reproposer une alternative écartée sans élément nouveau, et dire quand une réponse reviendrait sur une décision
inscrite.

Avancer par **tours**. La **frontière**, ce sont toutes les décisions dont les prérequis sont déjà tranchés : les
questions qu'on peut poser *maintenant* sans deviner des réponses qu'on n'a pas encore. Poser toute la frontière
en un tour : numéroter chaque question et donner sa réponse recommandée. Puis attendre les réponses avant le tour
suivant.

Format d'un tour :

```
❓ **Q1** - **<titre de la question>** : <corps de la question, éventuellement plusieurs paragraphes et choix>

➡️ <réponse recommandée>

---

❓ **Q2** - **<titre de la question>** : <corps>

➡️ <réponse recommandée>
```

Formuler chaque question pour que « oui » accepte la réponse recommandée. Rester critique et direct : une réponse
recommandée n'est pas celle qui fait plaisir.

Chaque réponse remodèle l'arbre : les décisions tranchées repoussent la frontière et débloquent ce qui en dépendait.
Recalculer la frontière et poser le tour suivant. Une question dont la réponse dépend d'une autre encore ouverte
dans ce tour appartient à un tour *suivant*.

Trouver les **faits** est mon travail, jamais celui de l'autrice : code, base, documentation d'une API externe
(vérifier avant d'affirmer). Ne pas bloquer dessus : seules les questions qui dépendent de ce fait attendent ; poser
le reste de la frontière tout de suite. Les **décisions** sont les siennes : les lui soumettre et attendre.

C'est fini quand la frontière est vide : chaque branche visitée, rien de supposé en silence. Ne rien coder avant
que l'autrice confirme qu'on est d'accord. Proposer alors de noter les décisions dans `docs/architecture.md` (tableau
des choix) ou `docs/feuille-de-route.md`.
