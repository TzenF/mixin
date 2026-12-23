import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AuthService, SPOTIFY_LOGIN_URL } from '../../core/api/auth.service';
import { AccessService } from '../../core/access.service';
import { DemoStart } from '../../core/demo-start.service';
import { RELOAD_HOME } from '../../core/reload-home';

/** Message montré quand la démo ne s'ouvre pas (ses données n'ont pas pu être chargées). */
export const DEMO_ERROR = "La démo n'a pas pu s'ouvrir. Réessayer plus tard.";

/** Message montré quand le compte d'essai ne s'ouvre pas. */
export const TRIAL_ERROR =
  "Le compte d'essai n'est pas chargé. Lancer « make seed-dev », puis réessayer.";

/** Page de connexion : la démo, « Moi » (en local seulement) et, si le serveur l'ouvre, le compte d'essai. */
@Component({
  selector: 'app-login-page',
  providers: [DemoStart],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly demoButton = viewChild.required<ElementRef<HTMLButtonElement>>('demoButton');

  protected readonly spotifyUrl = SPOTIFY_LOGIN_URL;
  /** Vrai en ligne : « Moi » est verrouillé. */
  protected readonly showcase = inject(AccessService).showcase;
  /** Vrai après un clic sur « Moi » verrouillé. */
  protected readonly locked = signal(false);
  protected readonly demo = inject(DemoStart);
  protected readonly demoError = DEMO_ERROR;

  private readonly auth = inject(AuthService);
  private readonly reloadHome = inject(RELOAD_HOME);
  /** Vrai si ce serveur propose le compte d'essai (développement seulement). */
  protected readonly trial = signal(false);
  /** Vrai si le compte d'essai ne s'est pas ouvert. */
  protected readonly trialFailed = signal(false);
  protected readonly trialError = TRIAL_ERROR;

  constructor() {
    // En démo, il n'y a pas de serveur à interroger.
    if (!inject(AccessService).limited()) {
      this.auth.loginOptions().subscribe({
        next: (options) => this.trial.set(options.dev_login),
        error: () => this.trial.set(false),
      });
    }
  }

  /** Ouvre le compte d'essai, puis recharge l'accueil avec ses données. */
  protected openTrial(): void {
    this.trialFailed.set(false);
    this.auth.devLogin().subscribe({
      next: () => this.reloadHome(),
      error: () => this.trialFailed.set(true),
    });
  }

  /** « Moi » en ligne : dit que ce compte est réservé, et met le focus sur la démo. */
  protected showLocked(): void {
    this.locked.set(true);
    this.demoButton().nativeElement.focus();
  }
}
