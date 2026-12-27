import { YouTubePlayer, YouTubePlayerOptions } from './youtube-api';

/**
 * Faux lecteur YouTube pour les tests : note les ordres reçus ; le test annonce lui-même les états.
 *
 * Usage : `{ provide: YOUTUBE_API, useValue: () => Promise.resolve({ Player: FakeYouTubePlayer }) }`.
 */
export class FakeYouTubePlayer implements YouTubePlayer {
  /** Dernier lecteur créé. */
  static last: FakeYouTubePlayer;
  readonly calls: string[] = [];

  constructor(
    _element: HTMLElement,
    private readonly options: YouTubePlayerOptions,
  ) {
    FakeYouTubePlayer.last = this;
    queueMicrotask(() => options.events.onReady());
  }

  /** Annonce un état, comme YouTube (0 fini, 1 lecture, 2 pause). */
  emit(data: number): void {
    this.options.events.onStateChange({ data });
  }

  /** Annonce une erreur, comme YouTube (100 supprimée, 101 et 150 refusée hors de YouTube). */
  emitError(data: number): void {
    this.options.events.onError({ data });
  }

  /** Annonce que le navigateur refuse de lancer le son sans un clic. */
  blockAutoplay(): void {
    this.options.events.onAutoplayBlocked();
  }

  /** Note la vidéo demandée. */
  loadVideoById(videoId: string): void {
    this.calls.push(`load:${videoId}`);
  }

  /** Note la reprise. */
  playVideo(): void {
    this.calls.push('play');
  }

  /** Note la pause. */
  pauseVideo(): void {
    this.calls.push('pause');
  }

  /** Note l'arrêt. */
  stopVideo(): void {
    this.calls.push('stop');
  }

  /** Note le retrait du lecteur. */
  destroy(): void {
    this.calls.push('destroy');
  }

  /** Position fixe : 50 s. */
  getCurrentTime(): number {
    return 50;
  }

  /** Durée fixe : 200 s. */
  getDuration(): number {
    return 200;
  }
}
