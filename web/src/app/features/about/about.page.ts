import { Component, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../core/language.service';
import { LanguageSwitchComponent } from '../../shared/language-switch/language-switch.component';

/** Page « À propos et confidentialité », en français ou en anglais : le projet, d'où viennent les chiffres, ce que la démo garde. */
@Component({
  selector: 'app-about-page',
  imports: [RouterLink, LanguageSwitchComponent],
  templateUrl: './about.page.html',
  styleUrl: './about.page.scss',
})
export class AboutPage {
  protected readonly lang = inject(LanguageService).lang;

  constructor() {
    const title = inject(Title);
    effect(() => {
      title.setTitle(
        this.lang() === 'en' ? 'About and privacy · Mixin' : 'À propos et confidentialité · Mixin',
      );
    });
  }
}
