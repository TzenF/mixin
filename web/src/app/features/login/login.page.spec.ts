import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AccessService } from '../../core/access.service';
import { FakeAccessService } from '../../core/access.service.fake';
import { RELOAD_HOME } from '../../core/reload-home';
import { DEMO_ERROR, LoginPage } from './login.page';

describe('LoginPage', () => {
  let http: HttpTestingController;
  let access: FakeAccessService;
  let reloadHome: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    access = new FakeAccessService();
    reloadHome = vi.fn<() => void>();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AccessService, useValue: access },
        { provide: RELOAD_HOME, useValue: reloadHome },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Affiche la page (en vitrine ou non). */
  async function render(showcase: boolean): Promise<ComponentFixture<LoginPage>> {
    access.showcase.set(showcase);
    const fixture = TestBed.createComponent(LoginPage);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  /** Raccourci : élément portant ce data-testid. */
  function byTestId(fixture: ComponentFixture<LoginPage>, id: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);
  }

  it('en local, « Moi » lance la connexion Spotify', async () => {
    const fixture = await render(false);

    expect(byTestId(fixture, 'login-me')?.getAttribute('href')).toBe('/api/auth/spotify/login');
  });

  it('en ligne, « Moi » est verrouillé : il le dit et met la démo sous le doigt', async () => {
    const fixture = await render(true);
    expect(byTestId(fixture, 'login-me')?.getAttribute('href')).toBeNull();
    expect(byTestId(fixture, 'login-locked')).toBeNull();

    byTestId(fixture, 'login-me')!.click();
    await fixture.whenStable();

    expect(byTestId(fixture, 'login-locked')?.textContent).toContain("réservé à l'auteur");
    expect(document.activeElement).toBe(byTestId(fixture, 'login-demo'));
  });

  it('propose la démo en premier', async () => {
    const root = (await render(true)).nativeElement as HTMLElement;
    const choices = Array.from(root.querySelectorAll('.choices button'));
    expect(choices.map((b) => b.getAttribute('data-testid'))).toEqual(['login-demo', 'login-me']);
  });

  it('ouvre la démo, puis recharge l’accueil', async () => {
    const fixture = await render(true);
    byTestId(fixture, 'login-demo')!.click();
    await fixture.whenStable();
    expect((byTestId(fixture, 'login-demo') as HTMLButtonElement).disabled).toBe(true);

    const request = http.expectOne('/api/demo');
    expect(request.request.method).toBe('POST');
    request.flush({ id: 'v', display_name: 'Visiteur', spotify_connected: false, demo: true });

    expect(reloadHome).toHaveBeenCalledTimes(1);
  });

  it('dit pourquoi la démo ne s’ouvre pas, et laisse réessayer', async () => {
    const fixture = await render(true);
    byTestId(fixture, 'login-demo')!.click();
    http.expectOne('/api/demo').flush(null, { status: 404, statusText: '' });
    await fixture.whenStable();

    expect(byTestId(fixture, 'login-error')?.textContent).toContain(DEMO_ERROR);
    expect((byTestId(fixture, 'login-demo') as HTMLButtonElement).disabled).toBe(false);
    expect(reloadHome).not.toHaveBeenCalled();
  });
});
