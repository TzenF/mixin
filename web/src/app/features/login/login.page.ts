import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AuthService, SPOTIFY_LOGIN_URL } from '../../core/api/auth.service';
import { AccessService } from '../../core/access.service';
import { RELOAD_HOME } from '../../shared/account-menu/account-menu.component';

/** Message montré quand la démo ne s'ouvre pas (ses données n'ont pas pu être chargées). */
export const DEMO_ERROR = "La démo n'a pas pu s'ouvrir. Réessayer plus tard.";

/** Page de connexion : « Moi » (mon compte, en local seulement) ou « Essayer la démo ». */
@Component({
  selector: 'app-login-page',
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly reloadHome = inject(RELOAD_HOME);
  private readonly demoButton = viewChild.required<ElementRef<HTMLButtonElement>>('demo');

  protected readonly spotifyUrl = SPOTIFY_LOGIN_URL;
  /** Vrai en ligne : « Moi » est verrouillé. */
  protected readonly showcase = inject(AccessService).showcase;
  /** Vrai après un clic sur « Moi » verrouillé. */
  protected readonly locked = signal(false);
  protected readonly starting = signal(false);
  protected readonly error = signal<string | null>(null);

  /** « Moi » en ligne : dit que ce compte est réservé, et met le focus sur la démo. */
  protected showLocked(): void {
    this.locked.set(true);
    this.demoButton().nativeElement.focus();
  }

  /** Ouvre une démo, puis recharge l'accueil avec ses données. */
  protected startDemo(): void {
    this.starting.set(true);
    this.error.set(null);
    this.auth.startDemo().subscribe({
      next: () => this.reloadHome(),
      error: () => {
        this.starting.set(false);
        this.error.set(DEMO_ERROR);
      },
    });
  }
}
