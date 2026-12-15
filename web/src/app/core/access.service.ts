import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Me } from './api/auth.service';

/** Réponse de GET /mode (voir backend/app/api/health.py). */
interface Mode {
  showcase: boolean;
}

/** Ce que l'appli propose : complète en local, réduite pour la vitrine en ligne et pour un visiteur de la démo. */
@Injectable({ providedIn: 'root' })
export class AccessService {
  private readonly http = inject(HttpClient);

  /** Vrai sur la vitrine en ligne : pas de Spotify, d'Explorer, d'analyse ni de correction. */
  readonly showcase = signal(false);
  /** Vrai si la personne connectée est un visiteur de la démo. */
  readonly demo = signal(false);
  /** Vrai quand Spotify, Explorer, « Corriger » et « Changer la vidéo » sont cachés. */
  readonly limited = computed(() => this.showcase() || this.demo());

  /** Lit le mode du serveur et qui est connecté (appelé une fois, par le composant racine). */
  load(): void {
    this.http.get<Mode>('/api/mode').subscribe({
      next: (mode) => this.showcase.set(mode.showcase),
      error: () => this.showcase.set(false),
    });
    this.http.get<Me>('/api/auth/me').subscribe({
      next: (me) => this.demo.set(me.demo),
      error: () => this.demo.set(false),
    });
  }
}
