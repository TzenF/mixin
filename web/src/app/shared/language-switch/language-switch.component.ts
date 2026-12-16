import { Component, inject } from '@angular/core';
import { Lang, LanguageService } from '../../core/language.service';

/** Deux boutons FR / EN pour lire les pages de présentation en français ou en anglais. */
@Component({
  selector: 'app-language-switch',
  templateUrl: './language-switch.component.html',
  styleUrl: './language-switch.component.scss',
})
export class LanguageSwitchComponent {
  private readonly language = inject(LanguageService);
  protected readonly lang = this.language.lang;
  protected readonly choices: readonly { lang: Lang; label: string; name: string }[] = [
    { lang: 'fr', label: 'FR', name: 'Français' },
    { lang: 'en', label: 'EN', name: 'English' },
  ];

  /** Affiche les pages dans cette langue. */
  protected choose(lang: Lang): void {
    this.language.set(lang);
  }
}
