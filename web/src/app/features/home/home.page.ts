import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Me, AuthService, SPOTIFY_LOGIN_URL } from '../../core/api/auth.service';
import { CatalogQuery, CatalogService } from '../../core/api/catalog.service';
import {
  PlaylistDetail,
  PlaylistItem,
  PlaylistService,
  PlaylistSummary,
} from '../../core/api/playlist.service';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import { formatDuration, playedDuration } from '../../shared/duration';
import { describeTransition } from '../../shared/key-moves';
import { VinylComponent } from '../../shared/vinyl/vinyl.component';
import { SetDiscComponent } from './set-disc/set-disc.component';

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

/** Nombre d'enchaînements à réparer montrés sur l'accueil (le reste est dans la playlist). */
const MAX_REFUSED = 3;

/** Nombre d'autres playlists proposées sous le set. */
const MAX_OTHERS = 6;

/** Un enchaînement refusé : place du premier morceau, les deux titres et la raison. */
interface RefusedTransition {
  place: number;
  from: string;
  to: string;
  reason: string;
}

/** Le set montré sur l'accueil : ma playlist en cours, sinon la plus récente. */
interface HomeSet {
  id: string;
  name: string;
  isCurrent: boolean;
  items: PlaylistItem[];
  duration: string;
  /** « 96 à 130 BPM », ou null si aucun morceau n'est analysé. */
  bpmRange: string | null;
  refused: RefusedTransition[];
}

/** Page d'accueil : mon set en cours (sinon ma dernière playlist) sur un vinyle, et ce qui n'y passe pas. */
@Component({
  selector: 'app-home-page',
  imports: [RouterLink, SetDiscComponent, VinylComponent],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  private readonly auth = inject(AuthService);
  private readonly catalog = inject(CatalogService);
  private readonly playlists = inject(PlaylistService);
  private readonly currentPlaylist = inject(CurrentPlaylistService);

  protected readonly maxRefused = MAX_REFUSED;
  protected readonly loginUrl = SPOTIFY_LOGIN_URL;
  /** Utilisateur connecté ; null pendant le chargement ; 'out' si personne n'est connecté. */
  protected readonly user = signal<Me | 'out' | null>(null);
  /** Nombre de mes morceaux en attente d'analyse, ou null tant qu'il n'est pas connu. */
  protected readonly pending = signal<number | null>(null);
  /** Mes playlists, les plus récentes d'abord ; null tant qu'elles ne sont pas chargées. */
  private readonly all = signal<PlaylistSummary[] | null>(null);
  /** Le set montré, ou null (aucune playlist, ou pas encore chargé). */
  protected readonly set = signal<HomeSet | null>(null);

  /** Playlist à montrer : celle en cours, sinon la plus récente ; null tant que les deux ne sont pas connues. */
  private readonly shownId = computed(() => {
    const all = this.all();
    if (all === null || this.currentPlaylist.editable() === null) {
      return null;
    }
    return this.currentPlaylist.current()?.id ?? all.at(0)?.id ?? null;
  });

  /** Vrai quand on sait qu'il n'y a aucune playlist à montrer, ou que son chargement a échoué. */
  protected readonly loaded = signal(false);

  /** Mes autres playlists, proposées sous le set. */
  protected readonly others = computed(() =>
    (this.all() ?? []).filter((p) => p.id !== this.shownId()).slice(0, MAX_OTHERS),
  );

  constructor() {
    this.auth.me().subscribe({
      next: (me) => {
        this.user.set(me);
        this.currentPlaylist.refresh();
        this.playlists.list().subscribe({
          next: (all) => {
            this.all.set(all);
            this.loaded.set(all.length === 0);
          },
          error: () => this.loaded.set(true),
        });
        this.catalog.tracks(PENDING_QUERY).subscribe({
          next: (page) => this.pending.set(page.total),
          error: () => this.pending.set(null),
        });
      },
      error: () => this.user.set('out'),
    });

    // Charge le set à montrer dès qu'on sait lequel ; un choix plus récent annule la demande précédente.
    effect((onCleanup) => {
      const id = this.shownId();
      if (id === null) {
        return;
      }
      const isCurrent = this.currentPlaylist.current()?.id === id;
      const request = this.playlists.get(id).subscribe({
        next: (detail) => this.set.set(summarize(detail, isCurrent)),
        error: () => this.loaded.set(true),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  /** Nom affiché, ou null si personne n'est connecté (ou pas encore chargé). */
  protected readonly displayName = computed(() => {
    const user = this.user();
    return user === null || user === 'out' ? null : user.display_name;
  });
}

/** Durée jouée, plage de BPM et enchaînements refusés d'une playlist. */
function summarize(detail: PlaylistDetail, isCurrent: boolean): HomeSet {
  const items = detail.items;
  const total = items.reduce(
    (sum, item) => sum + playedDuration(item.track.duration_ms, detail.played_percent),
    0,
  );
  const refused = items.slice(0, -1).flatMap((item, i) => {
    const view = describeTransition(item.transition_to_next);
    return view.kind === 'warn'
      ? [
          {
            place: i + 1,
            from: item.track.title,
            to: items[i + 1].track.title,
            reason: view.text.replace(/^⚠ /, ''),
          },
        ]
      : [];
  });
  return {
    id: detail.id,
    name: detail.name,
    isCurrent,
    items,
    duration: formatDuration(total),
    bpmRange: bpmRange(items),
    refused,
  };
}

/** Plage de BPM d'un set (« 96 à 130 BPM »), ou null si aucun morceau n'est analysé. */
function bpmRange(items: PlaylistItem[]): string | null {
  const known = items.flatMap((i) => (i.track.bpm === null ? [] : [Math.round(i.track.bpm)]));
  return known.length === 0 ? null : `${Math.min(...known)} à ${Math.max(...known)} BPM`;
}
