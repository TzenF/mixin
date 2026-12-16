import { Routes } from '@angular/router';
import { limitedOnly } from './core/limited.guard';
import { loggedIn } from './core/logged-in.guard';
import { RECREATE_ON_PARAMS } from './core/route-reuse';

/** Page d'aperçu de la démo, à la place d'une page de la version locale qui ne tourne pas en ligne. */
const localPreview = () =>
  import('./features/local-preview/local-preview.page').then((m) => m.LocalPreviewPage);

export const routes: Routes = [
  {
    path: '',
    canMatch: [loggedIn],
    loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage),
    title: 'Mixin',
  },
  // Personne n'est connecté : la présentation du projet.
  {
    path: '',
    loadComponent: () => import('./features/landing/landing.page').then((m) => m.LandingPage),
    title: 'Mixin, préparation de sets DJ',
  },
  {
    path: 'connexion',
    loadComponent: () => import('./features/login/login.page').then((m) => m.LoginPage),
    title: 'Connexion · Mixin',
  },
  {
    path: 'a-propos',
    loadComponent: () => import('./features/about/about.page').then((m) => m.AboutPage),
    title: 'À propos et confidentialité · Mixin',
  },
  {
    path: 'projet',
    loadComponent: () => import('./features/project/project.page').then((m) => m.ProjectPage),
    title: 'Le projet · Mixin',
  },
  {
    path: 'status',
    loadComponent: () => import('./features/status/status.page').then((m) => m.StatusPage),
    title: 'État des services · Mixin',
  },
  // Démo : aperçu de l'import Spotify et de l'Explorer, qui ne peuvent pas tourner en ligne.
  {
    path: 'spotify',
    canMatch: [limitedOnly],
    loadComponent: localPreview,
    data: { preview: 'spotify' },
    title: 'Importer de Spotify · Mixin',
  },
  {
    path: 'explore',
    canMatch: [limitedOnly],
    loadComponent: localPreview,
    data: { preview: 'explore' },
    title: 'Explorer · Mixin',
  },
  {
    path: 'spotify',
    loadComponent: () =>
      import('./features/spotify/spotify-playlists.page').then((m) => m.SpotifyPlaylistsPage),
    title: 'Importer de Spotify · Mixin',
  },
  {
    path: 'catalog',
    loadComponent: () => import('./features/catalog/catalog.page').then((m) => m.CatalogPage),
    title: 'Morceaux · Mixin',
  },
  {
    path: 'suggestions/:trackId',
    loadComponent: () =>
      import('./features/suggestions/suggestions.page').then((m) => m.SuggestionsPage),
    title: 'Suggestions · Mixin',
  },
  {
    path: 'explore',
    loadComponent: () => import('./features/explore/explore.page').then((m) => m.ExplorePage),
    title: 'Explorer · Mixin',
  },
  {
    path: 'catalog/map',
    loadComponent: () => import('./features/library/library.page').then((m) => m.LibraryPage),
    title: 'Carte de mes morceaux · Mixin',
  },
  // Ancienne adresse de la carte (favoris du navigateur).
  { path: 'library', redirectTo: 'catalog/map' },
  {
    path: 'playlists',
    loadComponent: () => import('./features/playlists/playlists.page').then((m) => m.PlaylistsPage),
    title: 'Sets · Mixin',
  },
  {
    path: 'playlists/:playlistId',
    loadComponent: () =>
      import('./features/playlists/playlist-detail.page').then((m) => m.PlaylistDetailPage),
    // La page lit l'identifiant une fois : passer à un autre set (« Dupliquer ») doit la recréer.
    data: { [RECREATE_ON_PARAMS]: true },
    title: 'Set · Mixin',
  },
  { path: '**', redirectTo: '' },
];
