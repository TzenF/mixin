# Tests de faisabilité

Scripts jetables écrits **avant** le code de l'application pour valider les hypothèses du plan.
Ils ne sont pas maintenus ; ils documentent pourquoi l'architecture est ce qu'elle est.

## 01 — Spotify + ReccoBeats (2 octobre 2026)

**Spotify, mode développement** — tout fonctionne :
lecture des playlists, des morceaux et des titres likés ; **création de playlist et ajout de morceaux** (HTTP 201) ;
**ISRC présent sur 32/32 morceaux** (retiré par Spotify en février 2026, rétabli en mars).

**ReccoBeats** — insuffisant :
couverture **19/32 (59 %)** sur une playlist DJ récente ; tonalité juste sur **3/9** morceaux vérifiés.

## 02 — Deezer (ISRC) + Essentia (2 octobre 2026)

**Deezer** : **32/32** morceaux retrouvés par ISRC, extrait de 30 s disponible pour tous.

**Essentia** (profil `edma`, sur l'extrait de 30 s) :
- BPM : concorde avec les références (écart max 1,9 BPM avec ReccoBeats)
- tonalité : **6/9 confirmées** par des transcriptions humaines (Hooktheory), 2 contestées, 1 erreur ;
  **tonique juste 9/9** — les erreurs sont des inversions majeur/mineur
- profils `bgate` et `temperley` moins bons → abandonnés

**Limite, écrite le 23/12/2026** : 9 morceaux vérifiés, c'est trop peu pour annoncer un taux de réussite, et la justesse
n'a pas été mesurée ailleurs. La comparer aux 75 morceaux relevés à la main de la démo demanderait leurs fichiers, que
l'autrice n'a plus. `make test-worker` montre seulement que l'analyse est bien branchée : sur un son fabriqué, tempo,
tonalité et temps connus sont retrouvés.

Point d'attention : Beatport (et donc Mixgraph) n'est **pas** une vérité terrain — il s'est trompé de mode
sur « Von dutch » face à la transcription humaine.

## Décisions qui en découlent

- Source principale : **Essentia sur l'extrait Deezer**, retrouvé par ISRC. ReccoBeats abandonné.
- Tonalité stockée avec **source et confiance** ; corrections manuelles prioritaires.
- Bouton « inverser majeur/mineur » : corrige l'erreur la plus fréquente en un clic.
- Essentia n'a **pas de version Linux ARM** : le worker doit tourner sur x86_64.

## 03 — Enchaînement calé sur le tempo (26 octobre 2026)

Question : un enchaînement calé (tempo et temps) s'entend-il mieux que le fondu actuel de « Écouter l'enchaînement » ?
6 paires de mes morceaux, écoute à l'aveugle (ordre tiré au hasard), une seule auditrice. Extraits analysés puis
supprimés ; la page (`03-beatmatch/index.html`) garde les extraits en mémoire du navigateur seulement.

**Vérifications préalables** :
- extrait écouté = extrait analysé : 1 identifiant Deezer différent sur 80 morceaux, fichier identique au bit près ;
- temps détectés par Essentia (`RhythmExtractor2013`, `ticks`) : clics justes à l'oreille sur les 12 extraits ;
  confiance du rythme entre 1,0 et 4,0 (Rude Boy la plus faible, 1,04).

**Échec de l'option `<audio>`** (lecteur du navigateur, `playbackRate` avec `preservesPitch`) :
- corriger la vitesse à chaque image (60 fois par seconde) rend le son saccadé : chaque changement relance l'étirement ;
- à vitesse fixe, plus de saccade, mais la position annoncée (`currentTime`) est fausse : écart mesuré constant
  d'environ 160 ms (≈ un tiers de temps), temps forts jamais ensemble sur 4 paires sur 6, même en décalant d'un temps.

**Option retenue : Web Audio** (`AudioBufferSourceNode`, départs posés sur l'horloge audio, vitesse façon vinyle :
la hauteur bouge avec la vitesse, +1 % ≈ +17 centièmes de demi-ton) :

| Paire | Écart de tempo | Hauteur | Préférée | Tonalité mieux jugée | Temps ensemble | Sonne faux |
|---|---|---|---|---|---|---|
| MONACO 1990 → Fire Fire | +0,6 % | 12 c | calée | calée | oui | non |
| Memories → Boss Final | −0,3 % | 5 c | fondu | calée | oui | non |
| Garçon → Flashing Lights | −4,7 % | 84 c | calée | calée | oui | **oui** |
| Hit 'Em → Rude Boy | +2,9 % | 50 c | calée | calée | oui | **oui** |
| Pilé → Bad Angel (diagonale) | −1,3 % | 22 c | fondu | calée | **non** | non |
| Good Feeling → SEQUÊNCIA (refusée) | +0,9 % | 15 c | calée | calée | oui | non |

- **Tonalité mieux jugée avec la version calée : 6 sur 6** ; préférée 4 sur 6 ; aucun écho ; temps ensemble 5 sur 6,
  sans avoir besoin de décaler B d'un temps.
- Hauteur : jugée fausse seulement au-delà de 50 centièmes (2,9 %) ; juste jusqu'à 22 (1,3 %). Limite retenue :
  **2 %** (35 centièmes), non mesurée entre 1,3 et 2,9 %.
- Pilé → Bad Angel : temps pas ensemble, cause non trouvée (premier temps de la mesure ? temps détecté décalé ?).

**Décision** : on continue, en Web Audio, vitesse façon vinyle, seulement si l'écart de tempo est d'au plus 2 % ;
au-delà, le fondu actuel. Limites : 6 paires et une seule oreille ; premier temps de la mesure inconnu ; extraits pris
au milieu des morceaux (ce n'est pas le vrai mix).

## 04 — Tidal : BPM et tonalité en second avis ? (29 novembre 2026)

Question : la spécification OpenAPI de Tidal (v1.10.277) annonce `bpm`, `key` et `keyScale` sur chaque morceau, ce
que ni Spotify ni Deezer ne donnent. Servent-ils de second avis sur Essentia ? Script `04-tidal/measure.py`, jeton
de catalogue (client credentials, sans utilisateur), pays FR, lecture seule de la base, aucun audio.

| Mesure | Résultat |
|---|---|
| Morceaux analysés avec ISRC | 2 279 |
| Retrouvés par ISRC (20 par appel, 114 appels, aucun 429) | **2 267 (99 %)** |
| Avec un BPM | **0** |
| Avec une tonalité | **0** |

Les champs `bpm`, `key` et `keyScale` sont **absents des réponses**, alors que la spécification les dit
obligatoires. Elle prévient que les champs qu'un client n'a pas le droit de lire sont masqués sans erreur : ils sont
sans doute réservés à un niveau d'accès supérieur (`PARTNER` ou interne) ou à un jeton utilisateur, **sans que la
spécification dise lequel**. Présents : titre, durée, ISRC, `popularity`, `explicit`, et
`availability: ["STREAM", "DJ"]`. Jeton : `scope` vide, valable 4 h, aucun en-tête de limite de débit.

**Décision** : Tidal n'apporte pas de second avis avec un accès tiers ordinaire. Non testé : un jeton utilisateur
(connexion PKCE), et les niveaux d'accès supérieurs (demande à Tidal). Le reste (playlists) reste à voir
si l'on veut Tidal comme destination d'export.

## 05 — Énergie mesurée sur l'extrait (29 novembre 2026)

Question : une mesure de l'extrait de 30 s prédit-elle l'énergie que je donne à un morceau ? Notes à l'aveugle de 1
à 5 des 33 morceaux de « vib » (morceau entier, de mémoire, ordre tiré au hasard, sans BPM ni mesure sous les yeux :
`05-energy/notes.csv`), puis mesures Essentia sur l'extrait Deezer, supprimé aussitôt (`measure.py` →
`mesures.csv`, chiffres seulement), corrélation de Spearman avec p par permutations (`compare.py`). Mesures et
composite (moyenne des z de sonie, taux d'attaques, centroïde) fixés **avant** de voir les notes.

| Mesure | rho | p |
|---|---|---|
| Danceability (Essentia) | −0,42 | 0,018 |
| BPM seul (référence) | 0,30 | 0,09 |
| RMS | 0,22 | 0,23 |
| Sonie EBU R128 | 0,14 | 0,44 |
| Composite fixé d'avance | 0,07 | 0,68 |
| Centroïde, taux d'attaques, complexité dynamique | ≈ 0 | > 0,7 |

- Rien ne prédit la note de façon fiable. La danceability, seule à sortir, va **à l'envers** et suit surtout le BPM
  (rho −0,44 entre elles : elle mesure la régularité du rythme, plus faible sur les morceaux rapides) ; avec 8 tests,
  p = 0,018 ne passe pas la correction de Bonferroni (≈ 0,006).
- Limites : une auditrice, 33 morceaux d'une seule playlist (BPM 123 à 163, surtout club), note du morceau entier
  contre mesure de 30 s pris au milieu.

**Décision** : pas d'énergie calculée automatiquement. L'idée d'une énergie notée à la main est écartée aussi :
la fonctionnalité « énergie » est abandonnée.
