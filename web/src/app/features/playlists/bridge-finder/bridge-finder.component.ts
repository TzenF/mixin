import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Subscription } from 'rxjs';
import { AccessService } from '../../../core/access.service';
import { apiErrorMessage } from '../../../core/api/api-error';
import { Bridge, CatalogService, SetPath } from '../../../core/api/catalog.service';
import { PlaylistService } from '../../../core/api/playlist.service';
import { describeTransition } from '../../../shared/key-moves';
import { PickRowComponent, PickTrack } from '../pick-row/pick-row.component';

type State =
  { kind: 'loading' } | { kind: 'ready'; bridges: Bridge[] } | { kind: 'error'; message: string };

type PathState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ready'; paths: SetPath[] }
  | { kind: 'error'; message: string };

/** Nombre de ponts proposés. */
const MAX_BRIDGES = 15;

/** Les morceaux qui passent entre A et B ; sans pont sur un enchaînement refusé, propose un chemin de plusieurs morceaux. */
@Component({
  selector: 'app-bridge-finder',
  imports: [PickRowComponent],
  templateUrl: './bridge-finder.component.html',
  styleUrl: './bridge-finder.component.scss',
})
export class BridgeFinderComponent {
  private readonly catalog = inject(CatalogService);
  private readonly playlists = inject(PlaylistService);
  /** Vrai dans la démo : aucun morceau hors des miens, la case « Chercher aussi… » n'aurait pas de sens. */
  protected readonly limited = inject(AccessService).limited;

  readonly playlistId = input.required<string>();
  readonly fromId = input.required<string>();
  readonly toId = input.required<string>();
  /** Place du morceau B dans la playlist : le pont y est inséré, B descend d'une place. */
  readonly position = input.required<number>();
  /** Vrai si A → B passe déjà : pas de recherche de chemin. */
  readonly compatible = input(false);
  /** Morceaux déjà dans la playlist (signalés, pas cachés). */
  readonly playlistTrackIds = input<ReadonlySet<string>>(new Set());
  /** Émis après l'insertion : `item_id` du (dernier) morceau inséré ; la playlist est à recharger. */
  readonly inserted = output<number>();

  protected readonly state = signal<State>({ kind: 'loading' });
  /** Chemins de plusieurs morceaux, cherchés seulement quand aucun pont n'existe. */
  protected readonly pathState = signal<PathState>({ kind: 'idle' });
  /** Chercher aussi hors de « mes morceaux » (Explorer compris). */
  protected readonly everywhere = signal(false);
  /** Vrai pendant l'insertion. */
  protected readonly inserting = signal(false);

  /** Ponts affichés, avec le texte de leurs deux enchaînements. */
  protected readonly rows = computed(() => {
    const s = this.state();
    return s.kind === 'ready'
      ? s.bridges.map((bridge) => ({
          bridge,
          track: { ...bridge, id: bridge.track_id } satisfies PickTrack,
          notes: [
            `Avant : ${describeTransition(bridge.incoming).text}`,
            `Après : ${describeTransition(bridge.outgoing).text}`,
          ],
          inPlaylist: this.playlistTrackIds().has(bridge.track_id),
        }))
      : [];
  });

  /** Chemins affichés : morceaux (signalés s'ils sont déjà dans la playlist) et texte de chaque enchaînement. */
  protected readonly pathRows = computed(() => {
    const s = this.pathState();
    return s.kind === 'ready'
      ? s.paths.map((path) => ({
          path,
          tracks: path.tracks.map((track) => ({
            track: {
              ...track,
            } satisfies PickTrack,
            inPlaylist: this.playlistTrackIds().has(track.id),
          })),
          steps: path.steps.map((step) => describeTransition(step.transition).text),
        }))
      : [];
  });

  /** Message d'erreur de la recherche de chemin, ou null. */
  protected readonly pathError = computed(() => {
    const s = this.pathState();
    return s.kind === 'error' ? s.message : null;
  });

  /** Message d'erreur, ou null. */
  protected readonly errorMessage = computed(() => {
    const s = this.state();
    return s.kind === 'error' ? s.message : null;
  });

  constructor() {
    // Une autre place (ou le morceau qu'on vient d'insérer) : nouvelle recherche, la précédente est abandonnée.
    effect((onCleanup) => {
      this.fromId();
      this.toId();
      const scope = this.everywhere() ? 'all' : 'mine';
      const request = untracked(() => this.search(scope));
      onCleanup(() => request.unsubscribe());
    });
  }

  /** Cherche aussi dans tout le catalogue, ou seulement dans mes morceaux. */
  protected setEverywhere(value: boolean): void {
    this.everywhere.set(value);
  }

  /** Insère le pont entre A et B. */
  protected insert(bridge: Bridge): void {
    this.inserting.set(true);
    this.playlists.addTrack(this.playlistId(), bridge.track_id, this.position()).subscribe({
      next: (item) => this.done(item.item_id),
      error: (err: HttpErrorResponse) => this.failed(err),
    });
  }

  /** Insère tous les morceaux du chemin entre A et B. */
  protected insertPath(path: SetPath): void {
    this.inserting.set(true);
    this.playlists
      .insertTracks(
        this.playlistId(),
        path.tracks.map((t) => t.id),
        this.position(),
      )
      .subscribe({
        next: (items) => this.done(items[items.length - 1].item_id),
        error: (err: HttpErrorResponse) => this.failed(err),
      });
  }

  /** Cherche des chemins de plusieurs morceaux (même portée que les ponts). */
  protected searchPaths(): void {
    this.pathState.set({ kind: 'loading' });
    this.catalog.paths(this.fromId(), this.toId(), this.everywhere() ? 'all' : 'mine').subscribe({
      next: (paths) => this.pathState.set({ kind: 'ready', paths }),
      error: (err: HttpErrorResponse) =>
        this.pathState.set({
          kind: 'error',
          message: apiErrorMessage(err, 'Impossible de chercher un chemin.'),
        }),
    });
  }

  /** Après une insertion réussie : la page recharge la playlist, puis place le panneau après ce morceau. */
  private done(itemId: number): void {
    this.inserting.set(false);
    this.inserted.emit(itemId);
  }

  /** Après un échec d'insertion. */
  private failed(err: HttpErrorResponse): void {
    this.inserting.set(false);
    this.state.set({
      kind: 'error',
      message: apiErrorMessage(err, "Impossible d'insérer ce morceau."),
    });
  }

  /** Charge les meilleurs ponts, dans mes morceaux ou partout. */
  private search(scope: 'mine' | 'all'): Subscription {
    this.state.set({ kind: 'loading' });
    this.pathState.set({ kind: 'idle' });
    return this.catalog.bridges(this.fromId(), this.toId(), scope, MAX_BRIDGES).subscribe({
      next: (bridges) => this.state.set({ kind: 'ready', bridges }),
      error: (err: HttpErrorResponse) =>
        this.state.set({
          kind: 'error',
          message: apiErrorMessage(err, 'Impossible de chercher un pont.'),
        }),
    });
  }
}
