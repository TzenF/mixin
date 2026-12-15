import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

/** Clé de la session de démo dans le stockage de l'onglet. */
const SESSION_KEY = 'mixin-demo';

/**
 * Session de la démo : seul le fait d'être dans la démo survit à un rechargement (stockage de l'onglet) ; les
 * modifications, elles, sont perdues et la démo repart du set d'origine.
 */
@Injectable({ providedIn: 'root' })
export class DemoSession {
  private readonly storage = inject(DOCUMENT).defaultView?.sessionStorage ?? null;

  /** Vrai si l'onglet est dans la démo. */
  readonly active = signal(this.storage?.getItem(SESSION_KEY) === '1');

  /** Entre dans la démo. */
  start(): void {
    this.storage?.setItem(SESSION_KEY, '1');
    this.active.set(true);
  }

  /** Sort de la démo. */
  stop(): void {
    this.storage?.removeItem(SESSION_KEY);
    this.active.set(false);
  }
}
