import { Component, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { AccessService } from '../../core/access.service';
import { LOGIN_PAGE } from '../../core/api/auth.service';
import { DemoStart } from '../../core/demo-start.service';
import { LanguageService } from '../../core/language.service';
import { CAMELOT_KEYS } from '../../shared/camelot-geometry';
import { HeroComponent } from '../../shared/hero/hero.component';
import { LanguageSwitchComponent } from '../../shared/language-switch/language-switch.component';

/** Adresse du code source de Mixin. */
export const CODE_URL = 'https://github.com/TzenF/mixin';

/** Présentation du projet pour qui n'est pas connecté, en français ou en anglais : la démo en un clic, le but, puis comment ça marche. */
@Component({
  selector: 'app-landing-page',
  providers: [DemoStart],
  imports: [RouterLink, HeroComponent, LanguageSwitchComponent],
  templateUrl: './landing.page.html',
  styleUrl: './landing.page.scss',
})
export class LandingPage {
  protected readonly loginUrl = LOGIN_PAGE;
  protected readonly codeUrl = CODE_URL;
  /** Toutes les tonalités, pour le disque de la page. */
  protected readonly allKeys = [...CAMELOT_KEYS];
  protected readonly lang = inject(LanguageService).lang;
  protected readonly demo = inject(DemoStart);
  /** Vrai en ligne : pas de lien de connexion, mon compte n'y marche pas. */
  protected readonly showcase = inject(AccessService).showcase;

  constructor() {
    const title = inject(Title);
    effect(() => {
      title.setTitle(
        this.lang() === 'en' ? 'Mixin, DJ set preparation' : 'Mixin, préparation de sets DJ',
      );
    });
  }
}
