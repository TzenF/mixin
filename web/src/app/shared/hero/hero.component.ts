import {
  Component,
  ElementRef,
  booleanAttribute,
  computed,
  effect,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { mainHue } from '../iris';
import { IrisDiscComponent } from '../iris-disc/iris-disc.component';

/**
 * Haut d'une page : un disque irisé coupé par le coin de l'écran, fait de ce que la page montre, et sa lumière
 * derrière la page. Le contenu est fourni par la page ; un élément `disc` remplace le disque.
 */
@Component({
  selector: 'app-hero',
  imports: [IrisDiscComponent],
  templateUrl: './hero.component.html',
  styleUrl: './hero.component.scss',
})
export class HeroComponent {
  /** Tonalités de ce que la page montre, dans l'ordre (null : morceau pas analysé). */
  readonly keys = input.required<(string | null)[]>();
  /** Teinte du morceau qui joue, ajoutée à la lumière de la page ; null : celle du disque. */
  readonly lit = input<number | null>(null);
  /** Disque plus grand et moins coupé, pour un disque qu'on lit et qu'on clique. */
  readonly tall = input(false, { transform: booleanAttribute });
  /** Vrai pendant qu'un extrait de la page joue : le petit disque de la barre fine tourne. */
  readonly spinning = input(false);
  /** Titre de la barre fine qui reste sous le menu une fois l'en-tête sorti de l'écran (null : pas de barre). */
  readonly compactTitle = input<string | null>(null);

  /** Teinte la plus présente sur la page, ou null. */
  protected readonly hue = computed(() => mainHue(this.keys()));
  protected readonly litHue = computed(() => this.lit() ?? this.hue());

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
