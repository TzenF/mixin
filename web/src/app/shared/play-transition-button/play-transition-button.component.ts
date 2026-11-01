import { Component, computed, inject, input } from '@angular/core';
import { AudioPlayerService, TRANSITION } from '../../core/audio-player.service';
import { BEAT_SYNC } from '../beat-sync';

/** Avertissement affiché partout où l'on écoute un enchaînement. */
export const TRANSITION_DISCLAIMER =
  "Extraits Deezer de 30 s, souvent pris au milieu des morceaux : ce n'est pas la vraie fin de A ni le vrai début de B.";

/** Déroulé annoncé avant l'écoute : on ne sait qu'en chargeant les extraits si les tempos permettent de caler. */
const HOW = `Calé sur le tempo si les deux tempos sont à moins de ${BEAT_SYNC.maxTempoGap * 100} % (B accéléré ou ralenti, sa hauteur bouge un peu), sinon fondu de ${TRANSITION.fadeSeconds} s.`;

/**
 * Bouton « Écouter l'enchaînement » : fin de l'extrait de A puis début de celui de B, calé sur le tempo si possible,
 * sinon en fondu simple.
 */
@Component({
  selector: 'app-play-transition-button',
  templateUrl: './play-transition-button.component.html',
  styleUrl: './play-transition-button.component.scss',
})
export class PlayTransitionButtonComponent {
  private readonly player = inject(AudioPlayerService);

  readonly fromId = input.required<string>();
  readonly toId = input.required<string>();

  /** Cet enchaînement est celui qui joue (ou se charge). */
  protected readonly isCurrent = computed(() => {
    const current = this.player.current();
    return (
      current?.kind === 'transition' &&
      current.fromId === this.fromId() &&
      current.toId === this.toId()
    );
  });

  protected readonly loading = computed(
    () => this.isCurrent() && this.player.state() === 'loading',
  );
  protected readonly progress = computed(() => (this.isCurrent() ? this.player.progress() : 0));

  /** Échec concernant A ou B (le dernier essayé), ou null. */
  protected readonly error = computed(() => {
    const error = this.player.error();
    return error && (error.trackId === this.fromId() || error.trackId === this.toId())
      ? error
      : null;
  });

  /** Façon dont cet enchaînement est joué, une fois les extraits chargés (null : pas en cours, ou pas encore connu). */
  protected readonly mode = computed(() =>
    this.isCurrent() ? this.player.transitionMode() : null,
  );

  /** Info-bulle : le déroulé et l'avertissement, ou la raison de l'échec. */
  protected readonly hint = computed(() => {
    const error = this.error();
    if (error) {
      return error.message;
    }
    const mode = this.mode();
    const how =
      mode === 'synced'
        ? 'Calé sur le tempo : le premier temps de B tombe sur un temps de A.'
        : mode === 'fade'
          ? `Fondu simple de ${TRANSITION.fadeSeconds} s : tempos trop éloignés, ou temps pas encore mesurés.`
          : HOW;
    return `${how} ${TRANSITION_DISCLAIMER}`;
  });

  /** Lance ou arrête l'enchaînement. */
  protected toggle(): void {
    this.player.toggleTransition(this.fromId(), this.toId());
  }
}
