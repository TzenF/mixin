import { Routes } from '@angular/router';
import { loggedIn } from './core/logged-in.guard';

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
    path: 'status',
    loadComponent: () => import('./features/status/status.page').then((m) => m.StatusPage),
    title: 'État des services · Mixin',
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
    title: 'Set · Mixin',
  },
  { path: '**', redirectTo: '' },
];
