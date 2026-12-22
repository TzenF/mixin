import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AccessService } from '../../core/access.service';
import { FakeAccessService } from '../../core/access.service.fake';
import { LANG_STORAGE_KEY } from '../../core/language.service';
import { RELOAD_HOME } from '../../core/reload-home';
import { CODE_URL, LandingPage } from './landing.page';

describe('LandingPage', () => {
  let http: HttpTestingController;
  let reloadHome: ReturnType<typeof vi.fn<() => void>>;

  afterEach(() => {
    http.verify();
    localStorage.removeItem(LANG_STORAGE_KEY);
  });

  /** Affiche la page dans cette langue, en ligne ou en local. */
  async function render(
    lang: 'fr' | 'en' = 'fr',
    showcase = true,
  ): Promise<ComponentFixture<LandingPage>> {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    const access = new FakeAccessService();
    access.showcase.set(showcase);
    reloadHome = vi.fn<() => void>();
    TestBed.configureTestingModule({
      imports: [LandingPage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AccessService, useValue: access },
        { provide: RELOAD_HOME, useValue: reloadHome },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(LandingPage);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  /** Raccourci : élément portant ce data-testid. */
  function byTestId(fixture: ComponentFixture<LandingPage>, id: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);
  }

  it('présente le projet et mène à la fiche, au code et à la confidentialité', async () => {
    const fixture = await render();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toContain('Mixin');
    expect(page.querySelectorAll('ol li').length).toBe(3);
    const code = byTestId(fixture, 'landing-code');
    expect(code?.getAttribute('href')).toBe(CODE_URL);
    expect(code?.getAttribute('rel')).toBe('noopener');
    expect(byTestId(fixture, 'landing-about')?.getAttribute('href')).toBe('/a-propos');
    expect(byTestId(fixture, 'landing-project')?.getAttribute('href')).toBe('/projet');
  });

  it("montre l'appli : une image décrite, dont la place est réservée", async () => {
    const image = byTestId(await render(), 'landing-preview') as HTMLImageElement;

    expect(image.alt).toContain('Un set dans Mixin');
    expect(image.getAttribute('width')).toBeTruthy();
    expect(image.getAttribute('height')).toBeTruthy();
  });

  it('ouvre la démo en un clic, puis recharge l’accueil', async () => {
    const fixture = await render();
    const demo = byTestId(fixture, 'landing-demo') as HTMLButtonElement;
    expect(demo.textContent).toContain('Essayer la démo');

    demo.click();
    await fixture.whenStable();
    expect(demo.disabled).toBe(true);
    http
      .expectOne('/api/demo')
      .flush({ id: 'v', display_name: 'Visiteur', spotify_connected: false, demo: true });

    expect(reloadHome).toHaveBeenCalledTimes(1);
  });

  it('dit que la démo ne s’ouvre pas, et laisse réessayer', async () => {
    const fixture = await render();
    const demo = byTestId(fixture, 'landing-demo') as HTMLButtonElement;
    demo.click();
    http.expectOne('/api/demo').flush(null, { status: 404, statusText: '' });
    await fixture.whenStable();

    expect(byTestId(fixture, 'landing-error')?.textContent).toContain("n'a pas pu s'ouvrir");
    expect(demo.disabled).toBe(false);
    expect(reloadHome).not.toHaveBeenCalled();
  });

  it('ne propose la connexion qu’en local', async () => {
    expect(byTestId(await render('fr', true), 'landing-login')).toBeNull();
    TestBed.resetTestingModule();
    const local = await render('fr', false);
    expect(byTestId(local, 'landing-login')?.getAttribute('href')).toBe('/connexion');
  });

  it('se lit en anglais, avec les mêmes liens', async () => {
    const fixture = await render('en');

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('How it works');
    expect(byTestId(fixture, 'landing-demo')?.textContent).toContain('Try the demo');
    expect((byTestId(fixture, 'landing-preview') as HTMLImageElement).alt).toContain('A set in');
    expect(byTestId(fixture, 'landing-project')?.getAttribute('href')).toBe('/projet');
  });
});
