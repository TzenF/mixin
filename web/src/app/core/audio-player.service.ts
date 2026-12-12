import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { Observable, map, of, tap } from 'rxjs';
import { apiErrorMessage } from './api/api-error';
import { CatalogService, Preview } from './api/catalog.service';

/** Fabrique des éléments audio ; remplacée par des faux dans les tests (jsdom ne lit pas d'audio). */
export const AUDIO_FACTORY = new InjectionToken<() => HTMLAudioElement>('AUDIO_FACTORY', {
  providedIn: 'root',
  factory: () => () => new Audio(),
});

/** Une URL d'extrait est réutilisée jusqu'à 2 min avant son expiration. */
const URL_MARGIN_MS = 2 * 60_000;

/** État du lecteur. */
export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused';

/** Échec de lecture d'un morceau ; `final` : inutile de réessayer (pas d'extrait). */
export interface PlayError {
  trackId: string;
  message: string;
  final: boolean;
}

/**
 * Lecteur d'extraits Deezer de toute l'application : un seul son à la fois.
 *
 * Le navigateur lit directement l'URL du CDN de Deezer ; rien ne passe par notre serveur (règle n°5).
 */
@Injectable({ providedIn: 'root' })
export class AudioPlayerService {
  private readonly catalog = inject(CatalogService);
  private readonly createAudio = inject(AUDIO_FACTORY);

  /** Identifiant du morceau en cours (chargé, joué ou en pause), ou null. */
  readonly current = signal<string | null>(null);
  readonly state = signal<PlayerState>('idle');
  /** Avancement de ce qui joue, de 0 à 1. */
  readonly progress = signal(0);
  /** Dernier échec, ou null. */
  readonly error = signal<PlayError | null>(null);

  private readonly previews = new Map<string, { preview: Preview; validUntil: number }>();
  private audio: HTMLAudioElement | null = null;
  private session = 0;

  /** Lit le morceau, ou le met en pause / le reprend s'il est déjà en cours. */
  toggle(trackId: string): void {
    const audio = this.audio;
    if (this.current() === trackId && audio) {
      if (this.state() === 'playing') {
        audio.pause();
        this.state.set('paused');
      } else if (this.state() === 'paused') {
        void this.start(audio);
      }
      return;
    }
    this.playTrack(trackId);
  }

  /** Arrête tout. */
  stop(): void {
    this.session += 1;
    this.audio?.pause();
    this.audio?.removeAttribute('src');
    this.audio = null;
    this.current.set(null);
    this.state.set('idle');
    this.progress.set(0);
  }

  /** Lit un morceau du début à la fin de son extrait. */
  private playTrack(trackId: string): void {
    const session = this.begin(trackId);
    this.url(trackId).subscribe({
      next: (url) => {
        if (session !== this.session) {
          return;
        }
        const audio = this.open(url);
        this.on(audio, 'timeupdate', session, () =>
          this.progress.set(ratio(audio.currentTime, audio.duration)),
        );
        this.on(audio, 'ended', session, () => this.stop());
        // URL expirée pendant l'écoute (le CDN répond 403) : on la redemande une fois, puis on reprend.
        let retried = false;
        this.on(audio, 'error', session, () => {
          if (retried) {
            this.fail(trackId, "L'extrait n'a pas pu être lu.", false);
            return;
          }
          retried = true;
          const position = audio.currentTime;
          this.previews.delete(trackId);
          this.url(trackId).subscribe({
            next: (fresh) => {
              if (session !== this.session) {
                return;
              }
              audio.src = fresh;
              audio.currentTime = position;
              void this.start(audio);
            },
            error: (err: HttpErrorResponse) => this.failFromApi(trackId, err),
          });
        });
        void this.start(audio);
      },
      error: (err: HttpErrorResponse) => this.failFromApi(trackId, err),
    });
  }

  /** Arrête ce qui joue et prépare une nouvelle lecture ; renvoie son numéro (pour ignorer les réponses tardives). */
  private begin(trackId: string): number {
    this.stop();
    this.current.set(trackId);
    this.state.set('loading');
    this.error.set(null);
    return this.session;
  }

  /** Extrait : réutilisé si son URL est encore valable, sinon redemandé à l'API. */
  private preview(trackId: string): Observable<Preview> {
    const cached = this.previews.get(trackId);
    if (cached && cached.validUntil > Date.now()) {
      return of(cached.preview);
    }
    return this.catalog.preview(trackId).pipe(
      tap((preview) => {
        if (preview.expires_at !== null) {
          const validUntil = Date.parse(preview.expires_at) - URL_MARGIN_MS;
          this.previews.set(trackId, { preview, validUntil });
        }
      }),
    );
  }

  /** URL de l'extrait (voir preview()). */
  private url(trackId: string): Observable<string> {
    return this.preview(trackId).pipe(map((preview) => preview.url));
  }

  /** Écoute un événement de l'élément audio, seulement tant que cette lecture est la lecture en cours. */
  private on(audio: HTMLAudioElement, event: string, session: number, handler: () => void): void {
    audio.addEventListener(event, () => {
      if (session === this.session) {
        handler();
      }
    });
  }

  /** Nouvel élément audio pour cette URL (rattaché à la lecture en cours). */
  private open(url: string): HTMLAudioElement {
    const audio = this.createAudio();
    audio.preload = 'auto';
    audio.src = url;
    this.audio = audio;
    return audio;
  }

  /** Lance la lecture ; un refus du navigateur (lecture automatique bloquée) devient une erreur lisible. */
  private async start(audio: HTMLAudioElement): Promise<void> {
    const session = this.session;
    try {
      await audio.play();
      if (session === this.session) {
        this.state.set('playing');
      }
    } catch {
      if (session === this.session) {
        this.fail(
          this.current() ?? '',
          'Le navigateur a refusé la lecture : clique de nouveau.',
          false,
        );
      }
    }
  }

  /** Échec venant de notre API : 404 = pas d'extrait (définitif), sinon on pourra réessayer. */
  private failFromApi(trackId: string, err: HttpErrorResponse): void {
    this.fail(trackId, apiErrorMessage(err, "Impossible d'obtenir l'extrait."), err.status === 404);
  }

  /** Note l'échec et arrête la lecture. */
  private fail(trackId: string, message: string, final: boolean): void {
    this.stop();
    this.error.set({ trackId, message, final });
  }
}

/** Part de `value` sur `total`, entre 0 et 1 (0 si le total est inconnu). */
function ratio(value: number, total: number): number {
  return Number.isFinite(total) && total > 0 ? Math.min(1, Math.max(0, value / total)) : 0;
}
