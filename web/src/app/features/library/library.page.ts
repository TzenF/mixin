import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { apiErrorMessage } from '../../core/api/api-error';
import { LOGIN_PAGE } from '../../core/api/auth.service';
import { CatalogService, LibraryMap } from '../../core/api/catalog.service';
import { CAMELOT_KEYS } from '../../shared/camelot-geometry';
import { HeroComponent } from '../../shared/hero/hero.component';
import { TrackViewsComponent } from '../../shared/track-views/track-views.component';
import { BpmHistogramComponent } from './bpm-histogram/bpm-histogram.component';
import { KeyHeatmapComponent } from './key-heatmap/key-heatmap.component';

type State =
  | { kind: 'loading' }
  | { kind: 'disconnected' }
  | { kind: 'ready'; map: LibraryMap }
  | { kind: 'error'; message: string };

/** Page « Morceaux », vue carte : mes morceaux par tonalité et par BPM, et où il m'en manque. */
@Component({
  selector: 'app-library-page',
  imports: [
    RouterLink,
    HeroComponent,
    KeyHeatmapComponent,
    BpmHistogramComponent,
    TrackViewsComponent,
  ],
  templateUrl: './library.page.html',
  styleUrl: './library.page.scss',
})
export class LibraryPage {
  private readonly catalog = inject(CatalogService);

  protected readonly loginUrl = LOGIN_PAGE;
  protected readonly state = signal<State>({ kind: 'loading' });

  /** Carte chargée, ou null. */
  protected readonly map = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.map : null;
  });

  /** Mes tonalités dans l'ordre de la roue, chacune autant de fois que j'ai de morceaux (couleurs du disque). */
  protected readonly keys = computed(() => {
    const counts = this.map()?.keys ?? {};
    return CAMELOT_KEYS.flatMap((key) => Array<string>(counts[key] ?? 0).fill(key));
  });

  /** Message d'erreur de chargement, ou null. */
  protected readonly errorMessage = computed(() => {
    const s = this.state();
    return s.kind === 'error' ? s.message : null;
  });

  constructor() {
    this.load();
  }

  /** Charge la carte ; 401 = pas connectée. */
  protected load(): void {
    this.state.set({ kind: 'loading' });
    this.catalog.libraryMap().subscribe({
      next: (map) => this.state.set({ kind: 'ready', map }),
      error: (err: HttpErrorResponse) =>
        this.state.set(
          err.status === 401
            ? { kind: 'disconnected' }
            : {
                kind: 'error',
                message: apiErrorMessage(err, 'Impossible de charger la carte de tes morceaux.'),
              },
        ),
    });
  }
}
