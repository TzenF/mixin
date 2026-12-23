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

/** Texte d'une capture : ce qu'elle montre (pour qui ne la voit pas), et sa légende. */
interface ScreenText {
  alt: string;
  caption: string;
}

/** Capture de la démo, légendée dans les deux langues. */
interface Screen {
  image: string;
  width: number;
  height: number;
  fr: ScreenText;
  en: ScreenText;
}

/** Les trois écrans qui résument l'appli : voir le set, trouver la suite, réparer un passage. */
const SCREENS: Screen[] = [
  {
    image: 'demo/projet-set.jpg',
    width: 798,
    height: 396,
    fr: {
      alt: "Courbe du BPM d'un set de 15 morceaux, de 118 à 132 ; la chute finale, de 130 à 117, est en rouge.",
      caption:
        'Voir le set entier : le tempo, morceau par morceau. Seul le saut de la fin est signalé.',
    },
    en: {
      alt: 'BPM curve of a 15-track set, from 118 up to 132; the final drop, from 130 to 117, is in red.',
      caption: 'See the whole set: the tempo, track by track. Only the final jump is flagged.',
    },
  },
  {
    image: 'demo/projet-suggestions.jpg',
    width: 798,
    height: 776,
    fr: {
      alt: 'Suggestions après One Kiss (124 BPM, 7B) : I Follow Rivers et Switchblade, chacun avec sa tonalité et son écart de BPM.',
      caption: 'Trouver la suite : chaque suggestion dit pourquoi elle passe.',
    },
    en: {
      alt: 'Suggestions after One Kiss (124 BPM, 7B): I Follow Rivers and Switchblade, each with its key and BPM gap.',
      caption: 'Find what comes next: each suggestion says why it works.',
    },
  },
  {
    image: 'demo/projet-pont.jpg',
    width: 798,
    height: 626,
    fr: {
      alt: 'Panneau « Ajouter un morceau » entre Satisfaction et Sexy And I Know It : Von dutch et Rush passent des deux côtés.',
      caption:
        'Réparer un passage : quand deux morceaux ne vont pas ensemble, Mixin cherche celui qui fait le pont.',
    },
    en: {
      alt: '“Add a track” panel between Satisfaction and Sexy And I Know It: Von dutch and Rush work on both sides.',
      caption:
        'Fix a transition: when two tracks do not fit, Mixin looks for one that bridges them.',
    },
  },
];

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
  protected readonly screens = SCREENS;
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
