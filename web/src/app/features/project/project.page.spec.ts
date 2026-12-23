import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { LANG_STORAGE_KEY } from '../../core/language.service';
import { ProjectPage, projectDocUrl } from './project.page';

describe('ProjectPage', () => {
  afterEach(() => localStorage.removeItem(LANG_STORAGE_KEY));

  /** Affiche la page dans cette langue et rend son contenu. */
  async function render(lang: 'fr' | 'en'): Promise<HTMLElement> {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    TestBed.configureTestingModule({ imports: [ProjectPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ProjectPage);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  /** Adresses des liens qui ouvrent un nouvel onglet. */
  function externalLinks(page: HTMLElement): (string | null)[] {
    return [...page.querySelectorAll('a[target="_blank"]')].map((a) => a.getAttribute('href'));
  }

  it('présente le projet en français, avec ses documents en français', async () => {
    const page = await render('fr');

    expect(page.querySelector('h1')?.textContent).toBe('Le projet');
    expect(page.textContent).toContain('La difficulté réglée');
    expect(page.textContent).toContain('Claude Code');
    expect(externalLinks(page)).toContain(projectDocUrl('cahier-des-charges.md'));
    expect(externalLinks(page)).toContain(projectDocUrl('details.md'));
    expect(TestBed.inject(Title).getTitle()).toBe('Le projet · Mixin');
  });

  it('se lit en anglais, avec les documents anglais', async () => {
    const page = await render('en');

    expect(page.querySelector('h1')?.textContent).toBe('The project');
    expect(page.querySelector('main')?.getAttribute('lang')).toBe('en');
    expect(externalLinks(page)).toContain(projectDocUrl('en/specification.md'));
    expect(externalLinks(page)).not.toContain(projectDocUrl('cahier-des-charges.md'));
    expect(TestBed.inject(Title).getTitle()).toBe('The project · Mixin');
  });

  it('montre trois écrans, décrits et légendés dans la langue choisie', async () => {
    const captions: string[] = [];
    for (const lang of ['fr', 'en'] as const) {
      TestBed.resetTestingModule();
      const screens = [...(await render(lang)).querySelectorAll('[data-testid="project-screen"]')];
      expect(screens.map((s) => s.querySelector('img')?.getAttribute('src'))).toEqual([
        'demo/projet-set.jpg',
        'demo/projet-suggestions.jpg',
        'demo/projet-pont.jpg',
      ]);
      for (const screen of screens) {
        expect(screen.querySelector('img')?.alt).not.toBe('');
        captions.push(screen.querySelector('figcaption')?.textContent ?? '');
      }
    }
    expect(new Set(captions).size).toBe(6);
  });

  it('montre la vidéo de présentation dans la langue choisie, muette', async () => {
    const fr = await render('fr');
    const video = fr.querySelector<HTMLVideoElement>('[data-testid="presentation-video"]');
    expect(video?.getAttribute('src')).toBe('demo/mixin-fr.mp4');
    expect(video?.getAttribute('poster')).toBe('demo/mixin-fr.jpg');
    expect(video?.muted).toBe(true);

    TestBed.resetTestingModule();
    const en = await render('en');
    const englishVideo = en.querySelector('[data-testid="presentation-video"]');
    expect(englishVideo?.getAttribute('src')).toBe('demo/mixin-en.mp4');
    expect(englishVideo?.getAttribute('poster')).toBe('demo/mixin-en.jpg');
  });
});
