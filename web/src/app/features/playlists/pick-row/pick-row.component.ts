import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import { KeyLabelComponent } from '../../../shared/key-label/key-label.component';
import { PlayButtonComponent } from '../../../shared/play-button/play-button.component';

/** Ce qu'une ligne du panneau montre d'un morceau, d'où qu'il vienne (catalogue, pont, suggestion). */
export interface PickTrack {
  id: string;
  title: string;
  artists: string[];
  bpm: number | null;
  camelot: string | null;
  noPreview: boolean;
}

/** Un morceau proposé pour le set : écoute, titre, valeurs, remarques ; le bouton d'ajout est projeté. */
@Component({
  selector: 'app-pick-row',
  imports: [DecimalPipe, KeyLabelComponent, PlayButtonComponent],
  templateUrl: './pick-row.component.html',
  styleUrl: './pick-row.component.scss',
})
export class PickRowComponent {
  readonly track = input.required<PickTrack>();
  /** Vrai s'il est déjà dans le set : signalé, pas caché. */
  readonly inSet = input(false);
  /** Remarques sous le titre (enchaînement avant, après…). */
  readonly notes = input<string[]>([]);
}
