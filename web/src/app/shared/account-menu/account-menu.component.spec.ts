import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Me } from '../../core/api/auth.service';
import { AccountMenuComponent, RELOAD_HOME } from './account-menu.component';

const ME: Me = { id: 'u', display_name: 'Katia', spotify_connected: true };

describe('AccountMenuComponent', () => {
  let http: HttpTestingController;
  let reloadHome: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    reloadHome = vi.fn<() => void>();
    TestBed.configureTestingModule({
      imports: [AccountMenuComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: RELOAD_HOME, useValue: reloadHome },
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

  it('propose de connecter Spotify, sans déconnexion, quand personne n’est connecté', async () => {
    const fixture = await renderOpen(null);

    expect(byTestId(fixture, 'account-connect')?.getAttribute('href')).toBe(
      '/api/auth/spotify/login',
    );
    expect(byTestId(fixture, 'account-soon')).toBeNull();
    expect(byTestId(fixture, 'logout')).toBeNull();
  });

  it('propose de connecter Spotify à un compte qui ne l’a pas relié', async () => {
    const fixture = await renderOpen({ ...ME, spotify_connected: false });

    expect(byTestId(fixture, 'account-connect')).not.toBeNull();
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
