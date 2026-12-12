---
name: handoff
description: Résume la conversation en cours dans un document de passation, pour qu'une autre session reprenne le travail.
argument-hint: "À quoi servira la prochaine session ?"
disable-model-invocation: true
---

<!-- Adapté de mattpocock/skills (licence MIT, voir ../LICENSE-mattpocock-skills) : traduit. -->

Écrire un document de passation qui résume la conversation, pour qu'une nouvelle session reprenne le travail.
L'enregistrer dans le dossier temporaire de la session (le « scratchpad » s'il y en a un, sinon `$TMPDIR`, sinon
`/tmp`), **jamais dans le projet**, et donner son chemin complet.

Y mettre :

- ce qui a été fait, ce qui reste, et ce qui **n'a pas** été vérifié ;
- les décisions prises dans la conversation qui ne sont pas encore dans le `CLAUDE.md` ou `docs/` ;
- l'état de git : branche, ce qui est commité, poussé ou non (sans rien commiter) ;
- une section « skills conseillées » : celles que la prochaine session devrait charger.

Ne pas recopier ce qui est déjà ailleurs (`CLAUDE.md`, `docs/`, commits, diffs, `spikes/README.md`) : y renvoyer par chemin.

Masquer toute information sensible : jetons, clés, mots de passe, contenu de `.env`, données personnelles.

Si l'autrice a donné des arguments, ils décrivent le but de la prochaine session : orienter le document en fonction.
