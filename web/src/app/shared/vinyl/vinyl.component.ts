import { Component, input } from '@angular/core';

/** Rayons des sillons du disque (viewBox de 200 × 200, centre à 100). */
const GROOVES = [92, 84, 76, 68, 60, 52];

/** Vinyle décoratif avec son bras de lecture : il tourne et le bras se pose seulement pendant l'écoute. */
@Component({
  selector: 'app-vinyl',
  templateUrl: './vinyl.component.html',
  styleUrl: './vinyl.component.scss',
  host: { '[class.spinning]': 'spinning()', 'aria-hidden': 'true' },
})
export class VinylComponent {
  /** Vrai pendant qu'un extrait de cette page joue. */
  readonly spinning = input(false);

  protected readonly grooves = GROOVES;
}
