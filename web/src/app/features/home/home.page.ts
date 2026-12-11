import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Me, AuthService, SPOTIFY_LOGIN_URL } from '../../core/api/auth.service';
import { CatalogQuery, CatalogService } from '../../core/api/catalog.service';
import { PlaylistDetail, PlaylistService } from '../../core/api/playlist.service';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import { formatDuration, playedDuration } from '../../shared/duration';
import { HeroComponent } from '../../shared/hero/hero.component';
import { describeTransition } from '../../shared/key-moves';

/** Une entrée de la liste des pages. */
interface HomeLink {
  path: string;
  label: string;
  description: string;
}

const LINKS: HomeLink[] = [
  {
    path: '/catalog',
    label: 'Catalogue',
    description: 'Mes morceaux avec BPM et tonalité ; « Suggestions » pour enchaîner.',
  },
  {
    path: '/explore',
    label: 'Explorer',
    description: 'Tops et playlists éditoriales Deezer : de nouveaux morceaux à découvrir.',
  },
  {
    path: '/playlists',
    label: 'Playlists',
    description: 'Mes playlists et la qualité de chaque enchaînement.',
  },
  {
    path: '/library',
    label: 'Bibliothèque',
    description: 'La carte de mes tonalités et de mes tempos.',
  },
  {
    path: '/spotify',
    label: 'Spotify',
    description: 'Connexion à Spotify et import des playlists.',
  },
  { path: '/status', label: 'État', description: 'Base de données et file de tâches.' },
];

/** Mes morceaux en attente d'analyse : on ne lit que le total. */
const PENDING_QUERY: CatalogQuery = {
  scope: 'mine',
  q: '',
  bpmMin: null,
  bpmMax: null,
  key: '',
  status: 'pending',
  sort: 'title',
  limit: 1,
  offset: 0,
  favoritesOnly: false,
  source: null,
  fitsPlaylist: null,
  fitsOnly: false,
};

/** Résumé de la playlist en cours pour la tuile « Reprendre ». */
interface CurrentSummary {
  id: string;
  name: string;
  trackCount: number;
  duration: string;
  warnCount: number;
}

/** Page d'accueil : en-tête, la playlist en cours à reprendre, les analyses en attente et les pages de l'appli. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink, HeroComponent],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  private readonly auth = inject(AuthService);
  private readonly catalog = inject(CatalogService);
  private readonly playlists = inject(PlaylistService);
  protected readonly currentPlaylist = inject(CurrentPlaylistService);

  protected readonly links = LINKS;
  protected readonly loginUrl = SPOTIFY_LOGIN_URL;
  /** Utilisateur connecté ; null pendant le chargement ; 'out' si personne n'est connecté. */
  protected readonly user = signal<Me | 'out' | null>(null);
  /** Nombre de mes morceaux en attente d'analyse, ou null tant qu'il n'est pas connu. */
  protected readonly pending = signal<number | null>(null);
  /** Résumé de la playlist en cours, ou null (aucune, ou pas encore chargée). */
  protected readonly current = signal<CurrentSummary | null>(null);

  constructor() {
    this.auth.me().subscribe({
      next: (me) => {
        this.user.set(me);
        this.currentPlaylist.refresh();
        this.catalog.tracks(PENDING_QUERY).subscribe({
          next: (page) => this.pending.set(page.total),
          error: () => this.pending.set(null),
        });
      },
      error: () => this.user.set('out'),
    });

    // Charge le détail de la playlist en cours dès qu'elle est connue (durée, enchaînements à réparer).
    effect(() => {
      const id = this.currentPlaylist.current()?.id;
      if (id === undefined) {
        this.current.set(null);
        return;
      }
      this.playlists.get(id).subscribe({
        next: (detail) => this.current.set(summarize(detail)),
        error: () => this.current.set(null),
      });
    });
  }

  /** Nom affiché, ou null si personne n'est connecté (ou pas encore chargé). */
  protected readonly displayName = computed(() => {
    const user = this.user();
    return user === null || user === 'out' ? null : user.display_name;
  });
}

/** Nombre de morceaux, durée jouée et enchaînements refusés (⚠) d'une playlist. */
function summarize(detail: PlaylistDetail): CurrentSummary {
  const items = detail.items;
  const total = items.reduce(
    (sum, item) => sum + playedDuration(item.track.duration_ms, detail.played_percent),
    0,
  );
  const warnCount = items
    .slice(0, -1)
    .filter((item) => describeTransition(item.transition_to_next).kind === 'warn').length;
  return {
    id: detail.id,
    name: detail.name,
    trackCount: items.length,
    duration: formatDuration(total),
    warnCount,
  };
}
