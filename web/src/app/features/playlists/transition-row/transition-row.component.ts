import { Component, computed, inject, input } from '@angular/core';
import { TransitionRating } from '../../../core/api/catalog.service';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { TransitionView } from '../../../shared/key-moves';
import { TransitionRatingComponent } from '../../../shared/transition-rating/transition-rating.component';

/** Entre deux morceaux d'un set : ce que vaut l'enchaînement, et ma note si elle existe ; le bouton d'ajout est projeté. */
@Component({
  selector: 'app-transition-row',
  imports: [TransitionRatingComponent],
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

  /** Vrai pendant que le morceau d'avant joue : la lumière coule vers le suivant. */
  protected readonly playing = computed(
    () => this.player.current() === this.fromId() && this.player.state() === 'playing',
  );
}
