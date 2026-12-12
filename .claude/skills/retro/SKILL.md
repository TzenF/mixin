---
name: retro
description: Bilan d'une session de travail, pour améliorer le CLAUDE.md, les skills, les hooks et les contrôles automatiques.
argument-hint: "Ce qui a coincé, si quelque chose t'a marquée"
disable-model-invocation: true
---

<!-- Adapté de mattpocock/skills (retro + writing-for-agents, licence MIT, voir ../LICENSE-mattpocock-skills) : traduit, fusionné, sans agent relecteur ni CODING_STANDARDS.md. -->

# Bilan de session

Le but : que la prochaine session se passe mieux. On améliore l'**environnement** de travail, pas le code de Mixin.
**Proposer seulement** : rien n'est modifié avant le choix de l'autrice.

## 1. Relever les faits

Relire la session en cours : erreurs commises, corrections demandées par l'autrice, recherches longues, commandes
relancées, sorties énormes, règles oubliées. Chaque constat cite **un fait de la session**. Sans fait, pas de constat.

## 2. Choisir le bon endroit

| Ce qui s'est passé | Où ça va |
|---|---|
| Faute mécanique, repérable par un motif | un contrôle : règle ruff, test, hook dans `.claude/hooks/` ; vérifier d'abord qu'il n'existe pas déjà, débranché |
| Piège d'une API, d'une bibliothèque, de Docker | `docs/pieges.md`, dans sa section, avec la date |
| Élément réutilisable recréé ou introuvable | `docs/inventaire.md` |
| Décision prise dans la conversation | `docs/architecture.md`, `docs/design.md` ou `docs/feuille-de-route.md` ; l'alternative écartée avec sa raison |
| Méthode suivie plusieurs fois | une skill, ou une ligne dans une skill existante |
| Commande sans risque demandée à chaque fois | `.claude/settings.json`, à faire valider par l'autrice |

Un contrôle vaut mieux qu'une règle écrite : une règle s'oublie.

## 3. Alléger autant qu'on ajoute

Le `CLAUDE.md` est chargé en entier à **chaque** session : chaque ligne coûte, et noie les autres. Il reste **sous 100
lignes** : seulement ce qui sert à presque toutes les tâches, le détail va dans `docs/`. Pour chaque ajout,
chercher quoi retirer :

- **périmé** : contredit par le code ou par une décision plus récente (vérifier avant de l'affirmer) ;
- **en double** : la même règle à deux endroits ; en garder un ;
- **évident** : ce que le code, `make` ou un fichier de configuration montre en une commande ;
- **historique** : le récit d'une étape finie ; garder la décision et sa raison ;
- **rare** : utile une fois par mois ; le déplacer dans `docs/`, avec une ligne qui dit **quand** le lire.

Ne jamais retirer une des règles absolues, ni la raison d'une alternative écartée.

Pour écrire une ligne : dire ce qu'il faut faire plutôt que ce qu'il ne faut pas ; donner la raison quand elle
surprend ; un critère de fin vérifiable.

## 4. Rendre

Au plus cinq propositions, la plus utile d'abord : le fait, le changement exact (texte avant et après), son endroit, ce
qu'il évite. Puis la taille du `CLAUDE.md` avant et après (`wc -lc CLAUDE.md docs/*`). Attendre le choix de l'autrice.
