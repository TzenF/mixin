import { DOCUMENT } from '@angular/common';
import { InjectionToken, inject } from '@angular/core';

/** Recharge l'application sur l'accueil : après une déconnexion, aucune page ne garde mes données à l'écran. */
export const RELOAD_HOME = new InjectionToken<() => void>('RELOAD_HOME', {
  providedIn: 'root',
  factory: () => {
    const { location, baseURI } = inject(DOCUMENT);
    // La base du site, pas « / » : en ligne, le site est dans un sous-dossier (GitHub Pages).
    return () => location.assign(baseURI);
  },
});
