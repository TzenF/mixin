import { Component, input } from '@angular/core';
import { VinylComponent } from '../vinyl/vinyl.component';

/** Grand cadre d'en-tête d'une page : le vinyle à gauche, le contenu fourni par la page à droite. */
@Component({
  selector: 'app-hero',
  imports: [VinylComponent],
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.scss',
})
export class HeroComponent {
  /** Vrai pendant qu'un extrait de la page joue : le vinyle tourne. */
  readonly spinning = input(false);
}
