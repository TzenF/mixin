import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, InjectionToken, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService, LOGIN_PAGE, Me, SPOTIFY_LOGIN_URL } from '../../core/api/auth.service';
import { AccessService } from '../../core/access.service';

/** Recharge l'application sur l'accueil : après une déconnexion, aucune page ne garde mes données à l'écran. */
export const RELOAD_HOME = new InjectionToken<() => void>('RELOAD_HOME', {
  providedIn: 'root',
  factory: () => {
    const { location, baseURI } = inject(DOCUMENT);
    // La base du site, pas « / » : en ligne, le site est dans un sous-dossier (GitHub Pages).
    return () => location.assign(baseURI);
  },
});

/** Rond en haut à droite : mon compte (à venir), Spotify, état des services, réinitialiser la démo, déconnexion. */
@Component({
  selector: 'app-account-menu',
  imports: [RouterLink],
  templateUrl: './account-menu.component.html',
  styleUrl: './account-menu.component.scss',
  host: {
    '(document:click)': 'closeFromOutside($event)',
    '(focusout)': 'closeOnFocusOut($event)',
    '(keydown.escape)': 'closeAndFocus()',
  },
})
export class AccountMenuComponent {
  private readonly auth = inject(AuthService);
  private readonly reloadHome = inject(RELOAD_HOME);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly loginUrl = LOGIN_PAGE;
  protected readonly spotifyUrl = SPOTIFY_LOGIN_URL;
  /** Utilisateur connecté, ou null (personne, ou pas encore chargé). */
  protected readonly user = signal<Me | null>(null);
  protected readonly open = signal(false);
  /** Vrai si la dernière déconnexion a échoué. */
  protected readonly logoutFailed = signal(false);
  /** Vrai si la dernière réinitialisation de la démo a échoué. */
  protected readonly resetFailed = signal(false);
  /** Vrai sur la vitrine en ligne (pas de Spotify). */
  protected readonly showcase = inject(AccessService).showcase;
  /** Vrai sur le site en ligne et dans la démo : ni serveur, ni état des services. */
  protected readonly limited = inject(AccessService).limited;

  /** Première lettre de mon nom, ou null si personne n'est connecté. */
  protected readonly initial = computed(() => this.user()?.display_name.trim().at(0) ?? null);

  constructor() {
    this.loadUser();
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.open.set(false));
  }

  /** Ouvre ou ferme le menu ; à l'ouverture, relit la session (elle a pu expirer). */
  protected toggle(): void {
    this.open.update((open) => !open);
    if (this.open()) {
      this.logoutFailed.set(false);
      this.loadUser();
    }
  }

  /** Remet la copie de la démo à neuf, puis recharge l'accueil. */
  protected resetDemo(): void {
    this.resetFailed.set(false);
    this.auth.resetDemo().subscribe({
      next: () => this.reloadHome(),
      error: () => this.resetFailed.set(true),
    });
  }

  /** Ferme la session, puis recharge l'application sur l'accueil. */
  protected logout(): void {
    this.auth.logout().subscribe({
      next: () => this.reloadHome(),
      error: () => this.logoutFailed.set(true),
    });
  }

  /** Ferme le menu quand on clique ailleurs dans la page. */
  protected closeFromOutside(event: Event): void {
    if (event.target instanceof Node && !this.host.nativeElement.contains(event.target)) {
      this.open.set(false);
    }
  }

  /** Ferme le menu quand la touche Tab en fait sortir. */
  protected closeOnFocusOut(event: FocusEvent): void {
    if (
      event.relatedTarget instanceof Node &&
      !this.host.nativeElement.contains(event.relatedTarget)
    ) {
      this.open.set(false);
    }
  }

  /** Échap : ferme le menu et rend le focus au rond. */
  protected closeAndFocus(): void {
    if (this.open()) {
      this.open.set(false);
      this.host.nativeElement.querySelector('button')?.focus();
    }
  }

  /** Lit qui est connecté. */
  private loadUser(): void {
    this.auth.me().subscribe({
      next: (me) => this.user.set(me),
      error: () => this.user.set(null),
    });
  }
}
