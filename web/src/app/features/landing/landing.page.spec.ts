import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CODE_URL, LandingPage } from './landing.page';

describe('LandingPage', () => {
  /** Affiche la page et rend son contenu. */
  async function render(): Promise<HTMLElement> {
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
  });
});
