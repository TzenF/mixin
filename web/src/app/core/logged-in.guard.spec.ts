import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';
import { loggedIn } from './logged-in.guard';

/** Le garde ne lit ni la route ni l'adresse : des arguments vides suffisent. */
const NO_ARGUMENTS = [{}, [], {}] as unknown as Parameters<typeof loggedIn>;

describe('loggedIn', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Demande au garde si la route passe, et renvoie sa réponse après celle du serveur. */
  function ask(
    answer: (request: ReturnType<HttpTestingController['expectOne']>) => void,
  ): boolean | null {
    let result: boolean | null = null;
    const verdict = TestBed.runInInjectionContext(() => loggedIn(...NO_ARGUMENTS));
    (verdict as Observable<boolean>).subscribe((value) => (result = value));
    answer(http.expectOne('/api/auth/me'));
    return result;
  }

  it('laisse passer quelqu’un de connecté', () => {
    expect(
      ask((r) => r.flush({ id: 'u', display_name: 'K', spotify_connected: false, demo: false })),
    ).toBe(true);
  });

  it('passe la main à la landing page si personne ne l’est', () => {
    expect(ask((r) => r.flush(null, { status: 401, statusText: '' }))).toBe(false);
  });
});
