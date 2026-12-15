# Mise en ligne

> Pas encore faite. À lire le jour d'un déploiement, ou avant de coder les comptes, les quotas ou la sécurité.

Hébergeur et reverse proxy pas encore choisis. Déjà en place : `ENVIRONMENT=production` refuse de démarrer
avec un réglage de dev (cookie non `Secure`, clé de chiffrement vide, redirect URI en HTTP, mot de passe de dev
de la base) et masque `/docs`.

Reste à faire au déploiement : vrais mots de passe Postgres et Redis, conteneurs non-root, pas de `--reload`
ni de `watchfiles`, aucun port de base ou de Redis publié, reverse proxy HTTPS qui sert le front et `/api` sur
la même origine, avec rate limiting sur `/auth/spotify/login` (sans session, il écrit une clé Redis à chaque
appel) et en-têtes de sécurité (CSP, HSTS ; la CSP doit autoriser le script
`https://www.youtube.com` et l'iframe `https://www.youtube-nocookie.com`), sauvegardes PostgreSQL, worker sur x86_64.

Vitrine (lot 6, 15/12/2026) : `SHOWCASE=true` ; sans Spotify, `TOKEN_ENCRYPTION_KEY` et `SPOTIFY_REDIRECT_URI`
ne sont pas exigés. Derrière le reverse proxy, lancer uvicorn avec `--proxy-headers` et `--forwarded-allow-ips`
réglé sur le proxy : sinon la limite de 10 démos par heure compte l'adresse du proxy pour tout le monde.

Ajouté le 12/12/2026 (revue de sécurité, de coût et juridique ; rien n'est codé) :
- **Coût plafonné** : hébergeur à prix fixe, ou plafond qui coupe vraiment le service (une alerte de budget n'arrête
  rien).
- **Limites d'appels** par adresse IP et par utilisateur, pas seulement sur la connexion Spotify : aucune n'existe
  aujourd'hui. En priorité les routes coûteuses : chemin entre deux morceaux (jusqu'à 1,8 s), import, analyse.
- **Quota par personne**, à l'ouverture des comptes : sources Deezer ajoutées (jusqu'à 2 000 titres chacune, nombre
  illimité aujourd'hui) et analyses demandées.
- **Pages légales** : confidentialité (dont cookies de connexion, et Deezer qui reçoit l'adresse IP à l'écoute),
  conditions d'utilisation, identité de l'éditeur. À faire relire : ce fichier n'est pas un avis juridique.
- **Suppression de compte** et de ses données : n'existe pas encore.
- **Conditions vérifiées le 12/12/2026** : Deezer, Spotify et Tidal interdisent l'analyse de leur contenu (voir
  « Mise en ligne » dans `docs/feuille-de-route.md`). Essentia : AGPL, donc code public sous licence compatible
  (le dépôt n'en a pas encore).

## Le son de la vitrine : toutes les pistes (audit du 12/12/2026)

But : du son **et** les animations (disque, égaliseur, lumière qui coule), sans enfreindre de règle. Lecture des
textes officiels, pas un avis juridique. « Non vérifié » = de mémoire.

| Piste | Animations | Vrais morceaux de l'autrice | Verdict |
|---|---|---|---|
| **Musique sous licence libre, fichiers chez nous** (CC BY, CC0 ; NC si le site reste gratuit) | Toutes, et même au rythme réel du son | Non : un set à composer | **Conseillé**. Analyse Essentia du fichier entier permise ; afficher auteur et licence ; vérifier morceau par morceau |
| **Musique d'amis DJ ou producteurs**, accord écrit | Toutes | Non | Bon complément ; l'accord doit couvrir diffusion et analyse |
| **Son fabriqué par Mixin** (boucle Web Audio : grosse caisse au BPM, accord dans la tonalité) | Toutes, calées exactement | Oui, mais pas leur son | **Conseillé en plus** : aucun droit, aucune dépendance, fait entendre ce que Mixin calcule. Qualité du rendu à essayer |
| **Lecteur Spotify intégré** | Zone grise : « ne pas synchroniser avec un média visuel ». L'API iFrame donne lecture, pause et position | Oui | Possible sans animation liée. Lecteur visible et intact, cookies à annoncer |
| **Lecteur SoundCloud intégré** | Zone grise : synchronisation interdite sans licence dans leurs conditions d'API ; position fournie | En partie (remix, inédits) | Même limite que Spotify |
| **Lecteur YouTube intégré** | Toutes, **autour** du lecteur : aucune interdiction de synchroniser trouvée dans leurs règles (06/11/2026) ; l'API donne lecture, pause et position | Oui, s'ils y sont et si l'intégration est autorisée | **Préféré par l'autrice (12/12/2026)**. Vidéo visible pendant l'écoute, 200 × 200 px au moins (480 × 270 conseillé), rien par-dessus, pas de son seul ; préciser que BPM et tonalité ne viennent pas de YouTube ; page de confidentialité ; publicités et cookies possibles |
| **Widget Deezer** | Non : combinaison avec des images interdite | Oui | Réservé aux développeurs approuvés |
| **Spotify Web Playback SDK** | Zone grise | Oui | Premium et 5 utilisateurs au plus : écarté |
| **Apple** (extraits iTunes, MusicKit) | Non : promotion de la boutique, ou abonnement | Oui | Écarté |
| **Fichiers du visiteur**, lus et analysés dans son navigateur | Toutes | Ceux du visiteur | Pour l'option C ; un recruteur n'en aura pas |
| **Acheter les droits** (Sacem et labels) | Selon contrat | Oui | Deux autorisations, œuvre et enregistrement (non vérifié) : disproportionné |
| **Musique générée par IA** | Toutes | Non | Possible selon la licence de l'outil (non vérifié) ; mauvais signal pour une appli de DJ |
| **Écoute par le micro ou le son de l'ordinateur** | Toutes | Oui | Aucun son fourni par le site ; gênant pour un visiteur |
| **Animations sans son** + lien « Écouter sur Spotify » | Toutes, lancées par le disque | Oui (lien) | Repli simple et sûr |
| **Extraits copiés chez nous**, même de 30 s | Toutes | Oui | **Non** : reproduction sans autorisation ; aucune durée « gratuite » à ma connaissance |
