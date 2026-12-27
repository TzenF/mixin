import { signal } from '@angular/core';
import { PlayError, PlayerState } from './audio-player.service';

/**
 * Faux AudioPlayerService pour les tests des composants et des pages : aucun son, aucune requête.
 *
 * Usage : `{ provide: AudioPlayerService, useValue: new FakeAudioPlayerService() }`.
 */
export class FakeAudioPlayerService {
  readonly current = signal<string | null>(null);
  readonly state = signal<PlayerState>('idle');
  readonly progress = signal(0);
  readonly error = signal<PlayError | null>(null);
  readonly slow = signal(false);
  readonly needsClick = signal(false);
  /** Appels reçus, dans l'ordre (« toggle:a », « play:a:video »). */
  readonly calls: string[] = [];

  /** Sans effet : il n'y a pas de vidéo. */
  attach(): void {
    return;
  }

  /** Sans effet : il n'y a pas de vidéo. */
  detach(): void {
    return;
  }

  /** Note l'appel et fait comme si le morceau jouait. */
  toggle(trackId: string): void {
    this.calls.push(`toggle:${trackId}`);
    this.start(trackId);
  }

  /** Note l'appel et fait comme si cette vidéo jouait. */
  play(trackId: string, videoId: string): void {
    this.calls.push(`play:${trackId}:${videoId}`);
    this.start(trackId);
  }

  /** Arrête tout, et oublie le dernier échec. */
  stop(): void {
    this.current.set(null);
    this.state.set('idle');
    this.error.set(null);
  }

  /** Fait comme si le morceau jouait. */
  private start(trackId: string): void {
    this.error.set(null);
    this.current.set(trackId);
    this.state.set('playing');
  }
}
