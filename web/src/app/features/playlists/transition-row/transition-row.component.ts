import { Component, computed, inject, input } from '@angular/core';
import { TransitionRating } from '../../../core/api/catalog.service';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { TransitionView } from '../../../shared/key-moves';
import { PlayTransitionButtonComponent } from '../../../shared/play-transition-button/play-transition-button.component';
import { TransitionRatingComponent } from '../../../shared/transition-rating/transition-rating.component';

/** Entre deux morceaux d'un set : ce que vaut l'enchaînement, l'écouter, puis le noter ; le bouton d'ajout est projeté. */
@Component({
  selector: 'app-transition-row',
  imports: [PlayTransitionButtonComponent, TransitionRatingComponent],
  templateUrl: './transition-row.component.html',
  styleUrl: './transition-row.component.scss',
})
export class TransitionRowComponent {
  private readonly player = inject(AudioPlayerService);

  readonly fromId = input.required<string>();
  readonly toId = input.required<string>();
  readonly transition = input.required<TransitionView>();
  /** Ma note de cet enchaînement, ou null. */
  readonly rating = input<TransitionRating | null>(null);

  /** Vrai pendant que cet enchaînement joue : la lumière coule de A vers B. */
  protected readonly playing = computed(() => {
    const current = this.player.current();
    return (
      current?.kind === 'transition' &&
      current.fromId === this.fromId() &&
      current.toId === this.toId() &&
      this.player.state() === 'playing'
    );
  });
}
