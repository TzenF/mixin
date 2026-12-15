import { AccessService } from '../../core/access.service';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { apiErrorMessage } from '../../core/api/api-error';
import { LOGIN_PAGE } from '../../core/api/auth.service';
import { PlaylistService, PlaylistSummary } from '../../core/api/playlist.service';
import { RatingService } from '../../core/api/rating.service';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import { HeroComponent } from '../../shared/hero/hero.component';
import { IrisDiscComponent } from '../../shared/iris-disc/iris-disc.component';
import { breakable } from '../../shared/set-title';

type State =
  | { kind: 'loading' }
  | { kind: 'disconnected' }
  | { kind: 'ready'; playlists: PlaylistSummary[] }
  | { kind: 'error'; message: string };

/** Page « Sets » : mes playlists (créées ici ou importées) ; créer, ouvrir, dupliquer, supprimer. */
@Component({
  selector: 'app-playlists-page',
  imports: [RouterLink, HeroComponent, IrisDiscComponent],
  templateUrl: './playlists.page.html',
  styleUrl: './playlists.page.scss',
})
export class PlaylistsPage {
  private readonly service = inject(PlaylistService);
  private readonly router = inject(Router);
  protected readonly currentPlaylist = inject(CurrentPlaylistService);

  protected readonly loginUrl = LOGIN_PAGE;
  /** Vrai sur la vitrine et pour un visiteur de la démo : Spotify, Explorer et corrections cachés. */
  protected readonly limited = inject(AccessService).limited;
  /** Nombre d'enchaînements que j'ai notés, ou null tant qu'il n'est pas connu. */
  protected readonly ratedCount = signal<number | null>(null);
  /** Tonalités de chacun de mes sets (couleurs de leurs disques). */
  protected readonly keys = signal<Record<string, (string | null)[]>>({});
  /** Celles du set en cours : le disque en haut de la page. */
  protected readonly currentKeys = computed(
    () => this.keys()[this.currentPlaylist.current()?.id ?? ''] ?? [],
  );
  protected readonly breakable = breakable;
  protected readonly state = signal<State>({ kind: 'loading' });
  /** Échec de la dernière action (créer, dupliquer, supprimer), ou null. */
  protected readonly actionError = signal<string | null>(null);

  /** Playlists affichées, ou null tant qu'elles ne sont pas chargées. */
  protected readonly playlists = computed(() => {
    const s = this.state();
    return s.kind === 'ready' ? s.playlists : null;
  });

  /** Message d'erreur de chargement, ou null. */
  protected readonly errorMessage = computed(() => {
    const s = this.state();
    return s.kind === 'error' ? s.message : null;
  });

  constructor() {
    this.load();
    this.currentPlaylist.refresh();
    inject(RatingService)
      .count()
      .subscribe({
        next: (count) => this.ratedCount.set(count),
        error: () => this.ratedCount.set(null),
      });
  }

  /** Charge mes playlists ; 401 = pas connectée. */
  protected load(): void {
    this.state.set({ kind: 'loading' });
    this.service.keys().subscribe({
      next: (keys) => this.keys.set(keys),
      error: () => this.keys.set({}), // les disques restent gris
    });
    this.service.list().subscribe({
      next: (playlists) => this.state.set({ kind: 'ready', playlists }),
      error: (err: HttpErrorResponse) =>
        this.state.set(
          err.status === 401
            ? { kind: 'disconnected' }
            : {
                kind: 'error',
                message: apiErrorMessage(err, 'Impossible de charger les playlists.'),
              },
        ),
    });
  }

  /** Ouvre le détail d'une playlist. */
  protected open(playlist: PlaylistSummary): void {
    void this.router.navigate(['/playlists', playlist.id]);
  }

  /** Crée un set avec ce nom ; il devient le set en cours. */
  protected create(nameInput: HTMLInputElement): void {
    const name = nameInput.value.trim();
    if (name === '') {
      return;
    }
    this.currentPlaylist.create(name).subscribe({
      next: () => {
        nameInput.value = '';
        this.load();
      },
      error: (err: HttpErrorResponse) => this.fail(err, 'Impossible de créer la playlist.'),
    });
  }

  /** Duplique le set. */
  protected duplicate(playlist: PlaylistSummary): void {
    this.service.copy(playlist.id).subscribe({
      next: () => {
        this.load();
        this.currentPlaylist.refresh();
      },
      error: (err: HttpErrorResponse) => this.fail(err, 'Impossible de dupliquer la playlist.'),
    });
  }

  /** Supprime la playlist après confirmation (les morceaux restent dans le catalogue). */
  protected remove(playlist: PlaylistSummary): void {
    if (!confirm(`Supprimer « ${playlist.name} » ? Les morceaux restent dans le catalogue.`)) {
      return;
    }
    this.service.delete(playlist.id).subscribe({
      next: () => {
        this.load();
        this.currentPlaylist.refresh();
      },
      error: (err: HttpErrorResponse) => this.fail(err, 'Impossible de supprimer la playlist.'),
    });
  }

  /** Affiche l'échec d'une action ; 401 = pas connectée. */
  private fail(err: HttpErrorResponse, fallback: string): void {
    if (err.status === 401) {
      this.state.set({ kind: 'disconnected' });
    } else {
      this.actionError.set(apiErrorMessage(err, fallback));
    }
  }
}
