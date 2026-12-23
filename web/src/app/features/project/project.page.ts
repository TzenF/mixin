import { Component, computed, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../core/language.service';
import { LanguageSwitchComponent } from '../../shared/language-switch/language-switch.component';
import { CODE_URL } from '../landing/landing.page';

/** Adresse d'un document du dossier `docs/projet/` du dépôt, sur GitHub. */
export function projectDocUrl(path: string): string {
  return `${CODE_URL}/blob/main/docs/projet/${path}`;
}

/** Fiche projet (contexte, rôle, choix, difficulté réglée, résultat, travail avec Claude Code), en français ou en anglais. */
@Component({
  selector: 'app-project-page',
  imports: [RouterLink, LanguageSwitchComponent],
  templateUrl: './project.page.html',
  styleUrl: './project.page.scss',
})
export class ProjectPage {
  protected readonly lang = inject(LanguageService).lang;
  protected readonly codeUrl = CODE_URL;
  /** Vidéo de présentation dans la langue choisie (chemin relatif : le site est dans un sous-dossier). */
  protected readonly videoUrl = computed(() => `demo/mixin-${this.lang()}.mp4`);
  /** Image montrée avant la lecture, à la place d'un cadre noir. */
  protected readonly posterUrl = computed(() => `demo/mixin-${this.lang()}.jpg`);
  /** Nom de la vidéo pour les lecteurs d'écran. */
  protected readonly videoLabel = computed(() =>
    this.lang() === 'en'
      ? 'Mixin presentation video, one minute'
      : 'Vidéo de présentation de Mixin, une minute',
  );
  protected readonly docs = {
    fr: {
      sheet: projectDocUrl('fiche-projet.md'),
      spec: projectDocUrl('cahier-des-charges.md'),
      claude: projectDocUrl('claude-code.md'),
      details: projectDocUrl('details.md'),
    },
    en: {
      sheet: projectDocUrl('en/project-sheet.md'),
      spec: projectDocUrl('en/specification.md'),
      claude: projectDocUrl('en/claude-code.md'),
      details: projectDocUrl('en/details.md'),
    },
  };

  constructor() {
    const title = inject(Title);
    effect(() => {
      title.setTitle(this.lang() === 'en' ? 'The project · Mixin' : 'Le projet · Mixin');
    });
  }
}
