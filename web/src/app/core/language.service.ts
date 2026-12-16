import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/** Langues des pages de présentation (l'application elle-même reste en français). */
export type Lang = 'fr' | 'en';

/** Clé du stockage local où le choix de langue est gardé. */
export const LANG_STORAGE_KEY = 'mixin-lang';

/**
 * Langue des pages de présentation : choix gardé, sinon celle du navigateur. `<html lang>` reste `fr` (l'appli est
 * en français) : chaque page traduite pose `lang` sur son `<main>`.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly storage = this.document.defaultView?.localStorage ?? null;
  private readonly current = signal<Lang>(this.initial());
  /** Langue affichée. */
  readonly lang = this.current.asReadonly();

  /** Change de langue et garde le choix pour les prochaines visites. */
  set(lang: Lang): void {
    this.current.set(lang);
    this.storage?.setItem(LANG_STORAGE_KEY, lang);
  }

  /** Langue au démarrage : celle choisie avant, sinon français si le navigateur l'est, sinon anglais. */
  private initial(): Lang {
    const stored = this.storage?.getItem(LANG_STORAGE_KEY);
    if (stored === 'fr' || stored === 'en') {
      return stored;
    }
    const browser = this.document.defaultView?.navigator.language ?? 'fr';
    return browser.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  }
}
