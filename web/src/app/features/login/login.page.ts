import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { SPOTIFY_LOGIN_URL } from '../../core/api/auth.service';
import { AccessService } from '../../core/access.service';
import { DemoStart } from '../../core/demo-start.service';

/** Message montré quand la démo ne s'ouvre pas (ses données n'ont pas pu être chargées). */
export const DEMO_ERROR = "La démo n'a pas pu s'ouvrir. Réessayer plus tard.";

/** Page de connexion : « Moi » (mon compte, en local seulement) ou « Essayer la démo ». */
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

  /** « Moi » en ligne : dit que ce compte est réservé, et met le focus sur la démo. */
  protected showLocked(): void {
    this.locked.set(true);
    this.demoButton().nativeElement.focus();
  }
}
