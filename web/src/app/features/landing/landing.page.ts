import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LOGIN_PAGE } from '../../core/api/auth.service';
import { CAMELOT_KEYS } from '../../shared/camelot-geometry';
import { HeroComponent } from '../../shared/hero/hero.component';

/** Adresse du code source de Mixin. */
export const CODE_URL = 'https://github.com/TzenF/mixin';

/** Présentation du projet pour qui n'est pas connecté : le but, comment ça marche, puis la connexion. */
@Component({
  selector: 'app-landing-page',
  imports: [RouterLink, HeroComponent],
  templateUrl: './landing.page.html',
  styleUrl: './landing.page.scss',
})
export class LandingPage {
  protected readonly loginUrl = LOGIN_PAGE;
  protected readonly codeUrl = CODE_URL;
  /** Toutes les tonalités, pour le disque de la page. */
  protected readonly allKeys = [...CAMELOT_KEYS];
}
