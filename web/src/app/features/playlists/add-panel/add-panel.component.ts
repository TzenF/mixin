import { UnavailableComponent } from '../../../shared/unavailable/unavailable.component';
import { AccessService } from '../../../core/access.service';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Observable, map } from 'rxjs';
import { apiErrorMessage } from '../../../core/api/api-error';
import { CatalogService, CatalogTrack } from '../../../core/api/catalog.service';
import { PlaylistItem, PlaylistService } from '../../../core/api/playlist.service';
import { KEY_MOVE_LABELS } from '../../../shared/key-moves';
import { BridgeFinderComponent } from '../bridge-finder/bridge-finder.component';
import { PickRowComponent, PickTrack } from '../pick-row/pick-row.component';

/** D'où viennent les morceaux proposés : ceux qui passent ici, tous les miens, ou ceux que je n'ai pas. */
type Source = 'fits' | 'mine' | 'new';

/** Écart de BPM accepté, comme dans la règle d'enchaînement (±6 %). */
const BPM_TOLERANCE = 0.06;
/** Morceaux montrés par recherche : au-delà, il vaut mieux préciser. */
const MAX_RESULTS = 30;
/** Attente après la dernière lettre tapée avant de chercher (ms). */
const TYPING_DELAY = 250;

/** Deux demandes identiques n'en font qu'une : recharger le set ne relance pas la recherche. */
const EQUAL_BY_VALUE = {
  equal: (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b),
};

/** Vrai si le BPM et la tonalité de ce morceau sont connus. */
function isAnalysed(track: CatalogTrack | undefined): boolean {
  return track !== undefined && track.bpm !== null && track.camelot !== null;
}

/** Un morceau proposé et ses remarques. */
interface Pick {
  track: PickTrack;
  notes: string[];
}

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; picks: Pick[]; total: number }
  | { kind: 'error'; message: string };

/** Panneau « Ajouter un morceau ici » : choisir un morceau pour une place du set, sans quitter le set. */
@Component({
  selector: 'app-add-panel',
  imports: [UnavailableComponent, BridgeFinderComponent, PickRowComponent],
  templateUrl: './add-panel.component.html',
  styleUrl: './add-panel.component.scss',
  host: { '(keydown.escape)': 'closed.emit()' },
})
export class AddPanelComponent {
  private readonly catalog = inject(CatalogService);
  private readonly playlists = inject(PlaylistService);
  /** Vrai dans la démo : les ponts sont calculés par le serveur ; l'onglet propose ce qui passe après le morceau d'avant. */
  protected readonly limited = inject(AccessService).limited;
  private readonly heading = viewChild.required<ElementRef<HTMLElement>>('heading');

  readonly playlistId = input.required<string>();
  readonly items = input.required<PlaylistItem[]>();
  /** Élément après lequel ajouter (`item_id`), ou null pour l'ouverture du set. */
  readonly after = input.required<number | null>();
  /** Émis après un ajout : `item_id` du (dernier) morceau ajouté ; la playlist est à recharger. */
  readonly inserted = output<number>();
  readonly closed = output<void>();

  /** Place où ira le morceau (0 = en tête). */
  protected readonly position = computed(
    () => this.items().findIndex((i) => i.item_id === this.after()) + 1,
  );
  /** Morceau juste avant, ou null en ouverture. */
  protected readonly before = computed(() => this.items()[this.position() - 1] ?? null);
  /** Morceau juste après, ou null en fin de set. */
  protected readonly next = computed(() => this.items()[this.position()] ?? null);
  /** Vrai entre deux morceaux analysés : on peut chercher ce qui passe des deux côtés. */
  protected readonly bridging = computed(() => {
    const [a, b] = [this.before()?.track, this.next()?.track];
    return isAnalysed(a) && isAnalysed(b);
  });
  /** Vrai quand les ponts (composant à part, hors démo) cherchent ce qui passe des deux côtés. */
  protected readonly bridges = computed(() => this.bridging() && !this.limited());
  /** Vrai si l'enchaînement actuel passe déjà. */
  protected readonly compatible = computed(
    () => this.before()?.transition_to_next?.compatible ?? false,
  );
  /** Vrai si on sait dire ce qui passe ici : entre deux morceaux analysés, ou après le dernier. */
  protected readonly canFit = computed(
    () => this.bridging() || (this.next() === null && isAnalysed(this.before()?.track)),
  );

  /** Onglet choisi ; celui qui ne peut rien proposer ici laisse la place à « Mes morceaux ». */
  private readonly chosen = signal<Source>('fits');
  protected readonly source = computed<Source>(() =>
    this.chosen() === 'fits' && !this.canFit() ? 'mine' : this.chosen(),
  );

  protected readonly query = signal('');
  /** BPM proches de la place seulement ; débrayé dès qu'on cherche un titre précis. */
  protected readonly nearOnly = linkedSignal(() => this.query() === '');

  /** Plage de BPM à moins de 6 % du morceau d'avant (à défaut, d'après), ou null si aucun n'est analysé. */
  protected readonly bpmRange = computed(() => {
    const bpm = this.before()?.track.bpm ?? this.next()?.track.bpm ?? null;
    return bpm === null
      ? null
      : {
          min: Math.ceil(bpm * (1 - BPM_TOLERANCE)),
          max: Math.floor(bpm * (1 + BPM_TOLERANCE)),
        };
  });

  protected readonly trackIds = computed(() => new Set(this.items().map((i) => i.track.id)));
  protected readonly state = signal<State>({ kind: 'loading' });
  protected readonly inserting = signal(false);
  /** Échec du dernier ajout, ou null. */
  protected readonly insertError = signal<string | null>(null);

  /** Morceaux proposés, ou null tant qu'ils ne sont pas chargés. */
  protected readonly results = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s : null;
  });

  /** Message d'erreur de recherche, ou null. */
  protected readonly errorMessage = computed(() => {
    const s = this.state();
    return s.kind === 'error' ? s.message : null;
  });

  /** Ce que la recherche demande ; null quand les ponts (composant à part) s'en chargent. */
  private readonly request = computed(() => {
    const source = this.source();
    if (source === 'fits') {
      return this.bridges()
        ? null
        : ({ kind: 'after', trackId: this.before()?.track.id ?? '' } as const);
    }
    return {
      kind: 'search',
      scope: source,
      q: this.query(),
      range: this.nearOnly() ? this.bpmRange() : null,
    } as const;
  }, EQUAL_BY_VALUE);

  constructor() {
    effect((onCleanup) => {
      const request = this.request();
      if (request === null) {
        return;
      }
      untracked(() => this.state.set({ kind: 'loading' }));
      const subscription = (
        request.kind === 'after'
          ? this.suggestionsAfter(request.trackId)
          : this.searchCatalog(request.scope, request.q, request.range)
      ).subscribe({
        next: (found) => this.state.set({ kind: 'ready', ...found }),
        error: (err: HttpErrorResponse) =>
          this.state.set({
            kind: 'error',
            message: apiErrorMessage(err, 'Impossible de chercher des morceaux.'),
          }),
      });
      onCleanup(() => subscription.unsubscribe());
    });
    afterNextRender(() => this.heading().nativeElement.focus({ preventScroll: true }));
  }

  /** Change d'onglet. */
  protected choose(source: Source): void {
    this.chosen.set(source);
  }

  private typing: ReturnType<typeof setTimeout> | undefined;

  /** Cherche ce texte, une fois la frappe terminée. */
  protected onType(value: string): void {
    clearTimeout(this.typing);
    this.typing = setTimeout(() => this.query.set(value.trim()), TYPING_DELAY);
  }

  /** Ajoute ce morceau à la place regardée. */
  protected insert(trackId: string): void {
    this.inserting.set(true);
    this.insertError.set(null);
    this.playlists.addTrack(this.playlistId(), trackId, this.position()).subscribe({
      next: (item) => {
        this.inserting.set(false);
        this.inserted.emit(item.item_id);
      },
      error: (err: HttpErrorResponse) => {
        this.inserting.set(false);
        this.insertError.set(apiErrorMessage(err, "Impossible d'ajouter ce morceau."));
      },
    });
  }

  /** Morceaux (de tout le catalogue) qui s'enchaînent après celui-ci, en fin de set. */
  private suggestionsAfter(trackId: string): Observable<{ picks: Pick[]; total: number }> {
    return this.catalog
      .suggestions(trackId, { scope: 'all', bpmTolerance: BPM_TOLERANCE, favoritesOnly: false })
      .pipe(
        map((found) => ({
          total: found.length,
          picks: found.map((s) => ({
            track: { ...s, id: s.track_id },
            notes: [
              s.half_double
                ? `${KEY_MOVE_LABELS[s.key_move]}, demi ou double tempo`
                : `${KEY_MOVE_LABELS[s.key_move]}, écart de tempo ${s.bpm_diff_pct.toFixed(1).replace('.', ',')} %`,
            ],
          })),
        })),
      );
  }

  /** Recherche libre dans mes morceaux, ou dans ceux que je n'ai pas. */
  private searchCatalog(
    scope: 'mine' | 'new',
    q: string,
    range: { min: number; max: number } | null,
  ): Observable<{ picks: Pick[]; total: number }> {
    return this.catalog
      .tracks({
        scope,
        q,
        bpmMin: range?.min ?? null,
        bpmMax: range?.max ?? null,
        key: '',
        status: '',
        sort: range === null ? 'title' : 'bpm',
        limit: MAX_RESULTS,
        offset: 0,
        favoritesOnly: false,
        source: null,
        fitsPlaylist: null,
        fitsOnly: false,
      })
      .pipe(
        map((page) => ({
          total: page.total,
          picks: page.items.map((t) => ({
            track: t,
            notes: [],
          })),
        })),
      );
  }
}
