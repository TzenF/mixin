import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AccessService } from './core/access.service';
import { CAMELOT_KEYS } from './shared/camelot-geometry';
import { IrisDiscComponent } from './shared/iris-disc/iris-disc.component';
import { AccountMenuComponent } from './shared/account-menu/account-menu.component';
import { VideoPlayerComponent } from './shared/video-player/video-player.component';

/** Une entrée du menu principal. */
interface NavLink {
  path: string;
  label: string;
}

/** Pastille du lien actif : position et taille relatives à la liste des liens. */
interface NavPill {
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
  /** Glisse depuis sa place précédente (pas à son apparition ni quand la fenêtre change de taille). */
  slide: boolean;
}

/** Pages du menu (l'accueil est le nom « Mixin » ; Spotify et l'état des services sont dans le menu du compte). */
export const NAV_LINKS: readonly NavLink[] = [
  { path: '/playlists', label: 'Sets' },
  { path: '/catalog', label: 'Morceaux' },
  { path: '/explore', label: 'Explorer' },
];

/** Composant racine : barre de menu, page correspondant à l'URL, et vidéo qui continue d'une page à l'autre. */
@Component({
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    AccountMenuComponent,
    IrisDiscComponent,
    VideoPlayerComponent,
  ],
  selector: 'app-root',
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly access = inject(AccessService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /**
   * Pages du menu ; dans la démo, Explorer montre un aperçu de la version locale. En ligne, aucune avant d'ouvrir la
   * démo : elles n'ont rien à montrer.
   */
  protected readonly links = computed(() =>
    this.access.showcase() && !this.access.demo() ? [] : NAV_LINKS,
  );
  /** Toutes les tonalités, pour le disque du nom « Mixin ». */
  protected readonly allKeys = [...CAMELOT_KEYS];
  private readonly topbar = viewChild.required<ElementRef<HTMLElement>>('topbar');
  private readonly linkList = viewChild.required<ElementRef<HTMLElement>>('linkList');
  protected readonly pill = signal<NavPill>({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    visible: false,
    slide: false,
  });

  /** Suit les changements de page pour placer la pastille ; publie la hauteur du menu. */
  constructor() {
    let frame = 0;
    inject(Router)
      .events.pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        // Après la mise à jour de la classe « active » des liens ; une seule mise en place par image.
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => this.placePill(true));
      });

    // La pastille suit son lien quand la liste change de taille (fenêtre, menu sur deux lignes).
    effect((onCleanup) => {
      const list = this.linkList().nativeElement;
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() => this.placePill(false));
      observer.observe(list);
      onCleanup(() => observer.disconnect());
    });

    // Hauteur du menu en variable CSS (--topbar-height) : une barre fixée juste dessous s'y cale, même quand le
    // menu passe sur deux lignes (téléphone).
    effect((onCleanup) => {
      const element = this.topbar().nativeElement;
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() =>
        document.documentElement.style.setProperty(
          '--topbar-height',
          `${element.getBoundingClientRect().height}px`,
        ),
      );
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  /** Porte le focus sur la page, après le menu. Fait à la main : avec `<base>`, « #contenu » mènerait à l'accueil. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    const main = this.host.nativeElement.querySelector('main');
    main?.setAttribute('tabindex', '-1');
    main?.focus();
  }

  /** Place la pastille sous le lien actif (cachée sur l'accueil) ; `slide` : glisser depuis l'ancien lien. */
  private placePill(slide: boolean): void {
    const list = this.linkList().nativeElement;
    const active = list.querySelector<HTMLElement>('a.active');
    if (active === null) {
      // Changement de page : elle s'efface sur place. Changement de taille : repliée, sinon l'ancienne place,
      // devenue hors de l'écran, élargirait la page (téléphone qu'on tourne).
      this.pill.update((pill) => ({
        ...(slide ? pill : { x: 0, y: 0, width: 0, height: 0 }),
        visible: false,
        slide: false,
      }));
      return;
    }
    const link = active.getBoundingClientRect();
    const origin = list.getBoundingClientRect();
    this.pill.update((pill) => ({
      x: link.left - origin.left,
      y: link.top - origin.top,
      width: link.width,
      height: link.height,
      visible: true,
      slide: slide && pill.visible,
    }));
  }
}
