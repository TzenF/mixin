import { Component, computed, inject, input } from '@angular/core';
import { AudioPlayerService } from '../../core/audio-player.service';

/** Bouton ▶ / ⏸ : écoute un morceau sur YouTube (un seul son à la fois dans toute l'application). */
@Component({
  selector: 'app-play-button',
  templateUrl: './play-button.component.html',
  styleUrl: './play-button.component.scss',
})
export class PlayButtonComponent {
  private readonly player = inject(AudioPlayerService);

  readonly trackId = input.required<string>();
  /** Titre du morceau : distingue ce bouton de ses voisins au lecteur d'écran. */
  readonly trackTitle = input.required<string>();

  /** Ce morceau est celui qui joue (ou se charge, ou est en pause). */
  protected readonly isCurrent = computed(() => this.player.current() === this.trackId());

  protected readonly playing = computed(
    () => this.isCurrent() && this.player.state() === 'playing',
  );
  protected readonly loading = computed(
    () => this.isCurrent() && this.player.state() === 'loading',
  );
  protected readonly progress = computed(() => (this.isCurrent() ? this.player.progress() : 0));

  /** Échec de lecture de ce morceau, ou null. */
  protected readonly error = computed(() => {
    const error = this.player.error();
    return error?.trackId === this.trackId() ? error : null;
  });

  /** Info-bulle : l'action, ou la raison de l'échec. */
  protected readonly hint = computed(() => {
    const error = this.error();
    if (error) {
      return error.message;
    }
    return this.playing() ? 'Mettre en pause' : 'Écouter sur YouTube';
  });

  /** Nom du bouton : l'action et le morceau. */
  protected readonly label = computed(() => `${this.hint()} : ${this.trackTitle()}`);

  /** Lit, met en pause ou reprend le morceau. */
  protected toggle(): void {
    this.player.toggle(this.trackId());
  }
}
