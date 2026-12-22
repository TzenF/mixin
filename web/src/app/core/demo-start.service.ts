import { Injectable, inject, signal } from '@angular/core';
import { AuthService } from './api/auth.service';
import { RELOAD_HOME } from './reload-home';

/** Ouvre la démo depuis un bouton ; à fournir par la page (`providers`), qui a ainsi son propre état. */
@Injectable()
export class DemoStart {
  private readonly auth = inject(AuthService);
  private readonly reloadHome = inject(RELOAD_HOME);

  /** Vrai pendant l'ouverture. */
  readonly starting = signal(false);
  /** Vrai si la démo ne s'est pas ouverte (ses données n'ont pas pu être chargées). */
  readonly failed = signal(false);

  /** Ouvre une démo, puis recharge l'accueil avec ses données. */
  start(): void {
    this.starting.set(true);
    this.failed.set(false);
    this.auth.startDemo().subscribe({
      next: () => this.reloadHome(),
      error: () => {
        this.starting.set(false);
        this.failed.set(true);
      },
    });
  }
}
