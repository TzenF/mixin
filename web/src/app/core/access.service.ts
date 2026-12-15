import { Injectable, computed, inject, signal } from '@angular/core';
import { DemoSession } from '../demo/demo-session';
import { STATIC_DEMO } from './build-mode';

/** Ce que l'appli propose : complète en local, réduite dans la démo (site en ligne, ou démo ouverte en local). */
@Injectable({ providedIn: 'root' })
export class AccessService {
  /** Vrai sur le site en ligne (démo statique) : pas de serveur, « Moi » verrouillé. */
  readonly showcase = signal(STATIC_DEMO).asReadonly();
  /** Vrai si l'onglet est dans la démo. */
  readonly demo = inject(DemoSession).active.asReadonly();
  /** Vrai quand Spotify, Explorer, « Corriger », « Changer la vidéo » et les outils du serveur sont cachés. */
  readonly limited = computed(() => this.showcase() || this.demo());
}
