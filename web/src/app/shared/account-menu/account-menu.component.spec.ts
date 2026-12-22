import { APP_BASE_HREF } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Me } from '../../core/api/auth.service';
import { AccessService } from '../../core/access.service';
import { FakeAccessService } from '../../core/access.service.fake';
import { RELOAD_HOME } from '../../core/reload-home';
import { AccountMenuComponent } from './account-menu.component';

const ME: Me = { id: 'u', display_name: 'Katia', spotify_connected: true, demo: false };

describe('AccountMenuComponent', () => {
  let http: HttpTestingController;
  let reloadHome: ReturnType<typeof vi.fn<() => void>>;
  let access: FakeAccessService;

  beforeEach(() => {
    reloadHome = vi.fn<() => void>();
    access = new FakeAccessService();
    TestBed.configureTestingModule({
      imports: [AccountMenuComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RELOAD_HOME, useValue: reloadHome },
        { provide: AccessService, useValue: access },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Répond à la lecture de la session : cet utilisateur, ou personne (401). */
  async function answerMe(
    fixture: ComponentFixture<AccountMenuComponent>,
    me: Me | null,
  ): Promise<void> {
    const request = http.expectOne('/api/auth/me');
    if (me === null) {
      request.flush({ detail: 'Non connecté' }, { status: 401, statusText: '' });
    } else {
      request.flush(me);
    }
    await fixture.whenStable();
  }

  /** Affiche le menu ouvert pour cet utilisateur. */
  async function renderOpen(me: Me | null): Promise<ComponentFixture<AccountMenuComponent>> {
    const fixture = TestBed.createComponent(AccountMenuComponent);
    fixture.detectChanges();
    await answerMe(fixture, me);
    byTestId(fixture, 'account')!.click();
    await answerMe(fixture, me);
    return fixture;
  }

  /** Raccourci : élément portant ce data-testid. */
  function byTestId(
    fixture: ComponentFixture<AccountMenuComponent>,
    id: string,
  ): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);
  }

  it('montre mon initiale, mon compte à venir, Spotify et l’état des services', async () => {
    const fixture = await renderOpen(ME);

    expect(byTestId(fixture, 'account')?.textContent?.trim()).toBe('K');
    expect(byTestId(fixture, 'account')?.getAttribute('aria-expanded')).toBe('true');
    expect(byTestId(fixture, 'account-panel')?.hidden).toBe(false);
    expect(byTestId(fixture, 'account-soon')?.textContent).toContain('À venir');
    expect(byTestId(fixture, 'account-spotify')?.getAttribute('href')).toBe('/spotify');
    expect(byTestId(fixture, 'account-status')?.getAttribute('href')).toBe('/status');
  });

  it('en ligne, propose la démo plutôt qu’une connexion', async () => {
    access.showcase.set(true);
    const fixture = await renderOpen(null);

    expect(byTestId(fixture, 'account-login')?.textContent).toContain('Essayer la démo');
  });

  it('mène à la page de connexion, sans déconnexion, quand personne n’est connecté', async () => {
    const fixture = await renderOpen(null);

    expect(byTestId(fixture, 'account-login')?.getAttribute('href')).toBe('/connexion');
    expect(byTestId(fixture, 'account-login')?.textContent).toContain('Se connecter');
    expect(byTestId(fixture, 'account-about')?.getAttribute('href')).toBe('/a-propos');
    expect(byTestId(fixture, 'account-soon')).toBeNull();
    expect(byTestId(fixture, 'logout')).toBeNull();
  });

  it('propose de connecter Spotify à un compte qui ne l’a pas relié', async () => {
    const fixture = await renderOpen({ ...ME, spotify_connected: false });

    expect(byTestId(fixture, 'account-connect')).not.toBeNull();
    expect(byTestId(fixture, 'logout')).not.toBeNull();
  });

  it('propose au visiteur de la démo de la réinitialiser, sans Spotify ni compte', async () => {
    const fixture = await renderOpen({ ...ME, display_name: 'Visiteur', demo: true });

    expect(byTestId(fixture, 'demo-reset')).not.toBeNull();
    expect(byTestId(fixture, 'account-connect')).toBeNull();
    expect(byTestId(fixture, 'account-spotify')).toBeNull();
    expect(byTestId(fixture, 'account-soon')).toBeNull();
  });

  it('cache l’état des services dans la démo : il n’y a pas de serveur', async () => {
    access.demo.set(true);
    const fixture = await renderOpen({ ...ME, display_name: 'Visiteur', demo: true });

    expect(byTestId(fixture, 'account-status')).toBeNull();
    expect(byTestId(fixture, 'account-about')).not.toBeNull();
  });

  it('réinitialise la démo, puis recharge l’accueil ; signale un échec', async () => {
    const fixture = await renderOpen({ ...ME, demo: true });
    byTestId(fixture, 'demo-reset')!.click();
    http.expectOne('/api/demo/reset').flush(null, { status: 500, statusText: '' });
    await fixture.whenStable();
    expect(byTestId(fixture, 'demo-reset-error')).not.toBeNull();
    expect(reloadHome).not.toHaveBeenCalled();

    byTestId(fixture, 'demo-reset')!.click();
    const request = http.expectOne('/api/demo/reset');
    expect(request.request.method).toBe('POST');
    request.flush(null, { status: 204, statusText: '' });
    expect(reloadHome).toHaveBeenCalledTimes(1);
  });

  it('ne propose pas Spotify sur la vitrine en ligne', async () => {
    access.showcase.set(true);
    const fixture = await renderOpen({ ...ME, spotify_connected: false });

    expect(byTestId(fixture, 'account-connect')).toBeNull();
    expect(byTestId(fixture, 'logout')).not.toBeNull();
  });

  it('se ferme avec Échap (focus rendu au rond) et au clic ailleurs', async () => {
    const fixture = await renderOpen(ME);
    document.body.appendChild(fixture.nativeElement as HTMLElement);

    byTestId(fixture, 'logout')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();
    expect(byTestId(fixture, 'account-panel')?.hidden).toBe(true);
    expect(document.activeElement).toBe(byTestId(fixture, 'account'));

    byTestId(fixture, 'account')!.click();
    await answerMe(fixture, ME);
    document.body.click();
    await fixture.whenStable();
    expect(byTestId(fixture, 'account-panel')?.hidden).toBe(true);
  });

  it('déconnecte, puis recharge l’accueil', async () => {
    const fixture = await renderOpen(ME);
    byTestId(fixture, 'logout')!.click();
    const request = http.expectOne('/api/auth/logout');
    expect(request.request.method).toBe('POST');
    expect(reloadHome).not.toHaveBeenCalled();
    request.flush(null, { status: 204, statusText: '' });

    expect(reloadHome).toHaveBeenCalledTimes(1);
  });

  it('signale une déconnexion en échec, sans recharger', async () => {
    const fixture = await renderOpen(ME);
    byTestId(fixture, 'logout')!.click();
    http.expectOne('/api/auth/logout').flush(null, { status: 500, statusText: '' });
    await fixture.whenStable();

    expect(byTestId(fixture, 'logout-error')).not.toBeNull();
    expect(reloadHome).not.toHaveBeenCalled();
  });
});

describe('AccountMenuComponent sous un sous-dossier', () => {
  it('mène à la connexion sous l’adresse de base du site (démo en ligne : /mixin/)', async () => {
    TestBed.configureTestingModule({
      imports: [AccountMenuComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: APP_BASE_HREF, useValue: '/mixin/' },
        { provide: AccessService, useValue: new FakeAccessService() },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AccountMenuComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    http.match('/api/auth/me').forEach((r) => r.flush({}, { status: 401, statusText: '' }));
    root.querySelector<HTMLButtonElement>('[data-testid="account"]')!.click();
    http.match('/api/auth/me').forEach((r) => r.flush({}, { status: 401, statusText: '' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="account-login"]')?.getAttribute('href')).toBe(
      '/mixin/connexion',
    );
  });
});
