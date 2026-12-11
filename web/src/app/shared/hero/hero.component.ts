import { Component, ElementRef, effect, input, signal, viewChild } from '@angular/core';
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
  /** Titre de la barre fine qui reste sous le menu une fois l'en-tête sorti de l'écran (null : pas de barre). */
  readonly compactTitle = input<string | null>(null);

  /** Vrai quand l'en-tête est passé sous le menu : la barre fine s'affiche. */
  protected readonly compact = signal(false);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');

  constructor() {
    effect((onCleanup) => {
      if (this.compactTitle() === null || typeof IntersectionObserver === 'undefined') {
        this.compact.set(false);
        return;
      }
      // Le haut de l'écran est caché par le menu : l'en-tête est « sorti » dès qu'il passe dessous.
      const menu = getComputedStyle(document.documentElement).getPropertyValue('--topbar-height');
      const observer = new IntersectionObserver(
        ([entry]) => this.compact.set(!entry.isIntersecting && entry.boundingClientRect.top < 0),
        { rootMargin: `-${menu.trim() || '0px'} 0px 0px 0px` },
      );
      observer.observe(this.frame().nativeElement);
      onCleanup(() => observer.disconnect());
    });
  }
}
