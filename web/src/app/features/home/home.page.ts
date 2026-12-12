import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService, SPOTIFY_LOGIN_URL } from '../../core/api/auth.service';
import { CatalogQuery, CatalogService } from '../../core/api/catalog.service';
import { PlaylistDetail, PlaylistItem, PlaylistService } from '../../core/api/playlist.service';
import { AudioPlayerService } from '../../core/audio-player.service';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import { CAMELOT_KEYS } from '../../shared/camelot-geometry';
import { formatDuration, playedDuration } from '../../shared/duration';
import { hueOf, mainHue } from '../../shared/iris';
import { IrisDiscComponent } from '../../shared/iris-disc/iris-disc.component';
import { KeyLabelComponent } from '../../shared/key-label/key-label.component';
import { describeTransition } from '../../shared/key-moves';
import { breakable, titleSize } from '../../shared/set-title';
import { SetDiscComponent } from '../../shared/set-disc/set-disc.component';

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

/** Nombre de sauts de tempo montrés sur l'accueil (le reste est dans le set). */
const MAX_JUMPS = 2;

/** Nombre d'autres sets proposés en petits disques ; au-delà, un lien vers tous les sets. */
const MAX_OTHERS = 12;

/** Un saut de tempo : place du premier morceau (0 = le premier du set) et les deux titres. */
interface TempoJump {
  place: number;
  from: string;
  to: string;
}

/** Le set montré sur le grand disque. */
interface HomeSet {
  id: string;
  name: string;
  titleSize: string;
  items: PlaylistItem[];
  duration: string;
  /** « 96 à 130 BPM », ou null si aucun morceau n'est analysé. */
  bpmRange: string | null;
  /** Teinte la plus jouée (degrés), ou null. */
  hue: number | null;
  jumps: TempoJump[];
}

/** Page d'accueil : mon set en cours sur un grand disque irisé, et mes autres sets à choisir en petits disques. */
@Component({
  selector: 'app-home-page',
  imports: [DecimalPipe, RouterLink, IrisDiscComponent, KeyLabelComponent, SetDiscComponent],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  private readonly catalog = inject(CatalogService);
  private readonly playlists = inject(PlaylistService);
  private readonly currentPlaylist = inject(CurrentPlaylistService);
  private readonly player = inject(AudioPlayerService);

  protected readonly maxJumps = MAX_JUMPS;
  protected readonly loginUrl = SPOTIFY_LOGIN_URL;
  /** Les 24 tonalités : le disque montré tant qu'il n'y a pas de set. */
  protected readonly allKeys = [...CAMELOT_KEYS];
  /** Vrai si personne n'est connecté. */
  protected readonly loggedOut = signal(false);
  /** Nombre de mes morceaux en attente d'analyse, ou null tant qu'il n'est pas connu. */
  protected readonly pending = signal<number | null>(null);
  /** Tonalités de chacun de mes sets (couleurs des petits disques). */
  private readonly keys = signal<Record<string, (string | null)[]>>({});
  /** Le set montré, ou null (aucun, ou pas encore chargé). */
  protected readonly set = signal<HomeSet | null>(null);
  /** Vrai si le set choisi n'a pas pu être chargé. */
  protected readonly failed = signal(false);

  private readonly currentId = computed(() => this.currentPlaylist.current()?.id ?? null);

  /** Vrai quand il n'y a rien à montrer : pas connectée, ou aucun set. */
  protected readonly empty = computed(
    () => this.loggedOut() || this.currentPlaylist.sets()?.length === 0,
  );

  /** Mes autres sets, avec leurs couleurs. */
  private readonly allOthers = computed(() =>
    (this.currentPlaylist.sets() ?? []).filter((p) => p.id !== this.currentId()),
  );
  protected readonly others = computed(() =>
    this.allOthers()
      .slice(0, MAX_OTHERS)
      .map((p) => ({ ...p, name: breakable(p.name), keys: this.keys()[p.id] ?? [] })),
  );
  protected readonly hasMore = computed(() => this.allOthers().length > MAX_OTHERS);

  /** Place du morceau sous le bras de lecture : au départ celui qui joue s'il est dans ce set, sinon le premier. */
  protected readonly place = linkedSignal<string | null, number>({
    source: () => this.set()?.id ?? null,
    computation: () => {
      const playing = this.player.current();
      const id = playing?.kind === 'track' ? playing.trackId : null;
      return Math.max(0, this.set()?.items.findIndex((i) => i.track.id === id) ?? 0);
    },
  });

  /** Morceau sous le bras, ou null si le set est vide. */
  protected readonly track = computed(() => this.set()?.items.at(this.place())?.track ?? null);
  protected readonly trackHue = computed(
    () => hueOf(this.track()?.camelot) ?? this.set()?.hue ?? null,
  );

  /** Vrai pendant que le morceau sous le bras joue. */
  protected readonly playing = computed(() => {
    const current = this.player.current();
    return (
      current?.kind === 'track' &&
      current.trackId === this.track()?.id &&
      this.player.state() === 'playing'
    );
  });

  /** Pourquoi ce morceau ne s'écoute pas, ou null. */
  protected readonly playError = computed(() => {
    const track = this.track();
    if (track?.analysis_status === 'no_preview') {
      return "Pas d'extrait Deezer pour ce morceau";
    }
    const error = this.player.error();
    return error !== null && error.trackId === track?.id ? error.message : null;
  });

  constructor() {
    inject(AuthService)
      .me()
      .subscribe({
        next: () => this.loadSets(),
        error: () => this.loggedOut.set(true),
      });

    // Charge le set en cours ; en choisir un autre entre-temps annule la demande précédente.
    effect((onCleanup) => {
      const id = this.currentId();
      if (id === null) {
        return;
      }
      const request = this.playlists.get(id).subscribe({
        next: (detail) => {
          this.failed.set(false);
          this.set.set(summarize(detail));
        },
        error: () => this.failed.set(true),
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  /** Fait de ce set le set en cours, et remonte au grand disque. */
  protected choose(id: string): void {
    this.currentPlaylist.select(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Amène sous le bras le morceau d'avant (-1) ou d'après (+1) ; après le dernier, on revient au premier. */
  protected step(by: number): void {
    const count = this.set()?.items.length ?? 0;
    this.goTo((this.place() + by + count) % count);
  }

  /** Amène ce morceau sous le bras ; si un son est en cours, c'est lui qu'on entend à la place. */
  protected goTo(place: number): void {
    this.place.set(place);
    const track = this.track();
    const current = this.player.current();
    const state = this.player.state();
    if (
      track === null ||
      (state !== 'playing' && state !== 'loading') ||
      (current?.kind === 'track' && current.trackId === track.id)
    ) {
      return;
    }
    if (track.analysis_status === 'no_preview') {
      this.player.stop();
    } else {
      this.player.toggle(track.id);
    }
  }

  /** Écoute l'extrait du morceau sous le bras, ou le met en pause. */
  protected togglePlay(): void {
    const track = this.track();
    if (track !== null) {
      this.player.toggle(track.id);
    }
  }

  /** Charge mes sets, leurs couleurs et le nombre d'analyses en attente. */
  private loadSets(): void {
    this.currentPlaylist.refresh();
    this.playlists.keys().subscribe({
      next: (keys) => this.keys.set(keys),
      error: () => this.keys.set({}), // les petits disques restent gris
    });
    this.catalog.tracks(PENDING_QUERY).subscribe({
      next: (page) => this.pending.set(page.total),
      error: () => this.pending.set(null),
    });
  }
}

/** Durée jouée, plage de BPM, couleur et sauts de tempo d'un set. */
function summarize(detail: PlaylistDetail): HomeSet {
  const items = detail.items;
  const total = items.reduce(
    (sum, item) => sum + playedDuration(item.track.duration_ms, detail.played_percent),
    0,
  );
  return {
    id: detail.id,
    name: breakable(detail.name),
    titleSize: titleSize(detail.name),
    items,
    duration: formatDuration(total),
    bpmRange: bpmRange(items),
    hue: mainHue(items.map((i) => i.track.camelot)),
    jumps: items
      .slice(0, -1)
      .flatMap((item, i) =>
        describeTransition(item.transition_to_next).kind === 'warn'
          ? [{ place: i, from: item.track.title, to: items[i + 1].track.title }]
          : [],
      ),
  };
}

/** Plage de BPM d'un set (« 96 à 130 BPM »), ou null si aucun morceau n'est analysé. */
function bpmRange(items: PlaylistItem[]): string | null {
  const known = items.flatMap((i) => (i.track.bpm === null ? [] : [Math.round(i.track.bpm)]));
  return known.length === 0 ? null : `${Math.min(...known)} à ${Math.max(...known)} BPM`;
}
