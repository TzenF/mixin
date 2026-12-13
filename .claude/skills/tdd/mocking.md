# Quand simuler

<!-- Adapté de mattpocock/skills (licence MIT) : traduit, ramené au projet. -->

Simuler **aux frontières du système** seulement :

- API externes : Spotify, Deezer (déjà fait dans les tests : jamais d'appel réel) ;
- Essentia (`FakeEssentia`) : lourd, et absent de l'image de l'API ;
- le temps et le hasard ;
- le son dans le navigateur (`FakeAudioPlayerService` ; lecteur YouTube : `YOUTUBE_API` et `FakeYouTubePlayer`).

Ne pas simuler :

- PostgreSQL : on teste sur la vraie base (fonctions SQL comprises) ;
- nos propres classes, services et dépôts ;
- tout ce qu'on contrôle.

## Concevoir pour pouvoir simuler

Aux frontières, des interfaces faciles à remplacer :

1. **Injecter les dépendances** plutôt que les créer à l'intérieur (en Python : passer le client au constructeur ;
   en Angular : `inject()` d'un jeton qu'un test peut fournir).
2. **Une méthode par opération externe** (comme `DeezerClient.get_track`, `SpotifyProvider.create_playlist`)
   plutôt qu'un `fetch(endpoint, options)` générique : chaque simulation renvoie une seule forme, sans logique
   conditionnelle dans le test, et on voit quelles opérations un test utilise.
