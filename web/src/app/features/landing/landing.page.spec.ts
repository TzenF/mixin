import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANG_STORAGE_KEY } from '../../core/language.service';
import { CODE_URL, LandingPage } from './landing.page';

describe('LandingPage', () => {
  afterEach(() => localStorage.removeItem(LANG_STORAGE_KEY));

  /** Affiche la page dans cette langue et rend son contenu. */
  async function render(lang: 'fr' | 'en' = 'fr'): Promise<HTMLElement> {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    TestBed.configureTestingModule({ imports: [LandingPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(LandingPage);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('présente le projet et mène à la connexion, au code et à la confidentialité', async () => {
    const page = await render();

    expect(page.querySelector('h1')?.textContent).toContain('Mixin');
    expect(page.querySelectorAll('ol li').length).toBe(3);
    expect(page.querySelector('[data-testid="landing-login"]')?.getAttribute('href')).toBe(
      '/connexion',
    );
    const code = page.querySelector('[data-testid="landing-code"]');
    expect(code?.getAttribute('href')).toBe(CODE_URL);
    expect(code?.getAttribute('rel')).toBe('noopener');
    expect(page.querySelector('[data-testid="landing-about"]')?.getAttribute('href')).toBe(
      '/a-propos',
    );
    expect(page.querySelector('[data-testid="landing-project"]')?.getAttribute('href')).toBe(
      '/projet',
    );
  });

  it('se lit en anglais, avec les mêmes liens', async () => {
    const page = await render('en');

    expect(page.textContent).toContain('How it works');
    expect(page.querySelector('[data-testid="landing-login"]')?.textContent).toContain('Sign in');
    expect(page.querySelector('[data-testid="landing-project"]')?.getAttribute('href')).toBe(
      '/projet',
    );
  });
});
