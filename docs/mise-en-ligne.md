# Mise en ligne

> Pas encore faite. À lire le jour d'un déploiement, ou avant de coder les comptes, les quotas ou la sécurité.

Hébergeur et reverse proxy pas encore choisis. Déjà en place : `ENVIRONMENT=production` refuse de démarrer
avec un réglage de dev (cookie non `Secure`, clé de chiffrement vide, redirect URI en HTTP, mot de passe de dev
de la base) et masque `/docs`.

Reste à faire au déploiement : vrais mots de passe Postgres et Redis, conteneurs non-root, pas de `--reload`
ni de `watchfiles`, aucun port de base ou de Redis publié, reverse proxy HTTPS qui sert le front et `/api` sur
la même origine, avec rate limiting sur `/auth/spotify/login` (sans session, il écrit une clé Redis à chaque
appel) et en-têtes de sécurité (CSP, HSTS ; la CSP doit autoriser `media-src` et `connect-src https://cdnt-preview.dzcdn.net` pour les
extraits : le fondu les lit en `<audio>`, l'enchaînement calé les télécharge par `fetch`), sauvegardes PostgreSQL, worker sur x86_64.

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
- **À vérifier avant de choisir l'hébergeur** : conditions de Deezer et de Spotify (surtout l'analyse des extraits,
  fonction centrale) et licence d'Essentia.
