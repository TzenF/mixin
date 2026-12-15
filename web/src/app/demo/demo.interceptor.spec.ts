import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { DEMO_DATA_URL } from './demo-data';
import { DemoSession } from './demo-session';
import { DEMO_TEST_DATA } from './demo-test-data';
import { apiPath, demoInterceptor } from './demo.interceptor';

describe('demoInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([demoInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    backend.verify();
    sessionStorage.clear();
  });

  it('reconnaît les adresses de l’API', () => {
    expect(apiPath('/api/playlists')).toBe('/playlists');
    expect(apiPath('/api/tracks?scope=all')).toBe('/tracks');
    expect(apiPath('/apiculture')).toBeNull();
    expect(apiPath('demo/demo-data.json')).toBeNull();
  });

  it('hors de la démo, laisse passer vers le vrai serveur', () => {
    http.get('/api/playlists').subscribe();

    backend.expectOne('/api/playlists').flush([]);
  });

  it('ouvre la démo, puis répond à la place du serveur, données chargées une fois', async () => {
    const started = firstValueFrom(http.post('/api/demo', null));
    backend.expectOne(DEMO_DATA_URL).flush(DEMO_TEST_DATA);
    await started;
    expect(TestBed.inject(DemoSession).active()).toBe(true);

    const playlists = await firstValueFrom(http.get<{ name: string }[]>('/api/playlists'));
    expect(playlists.map((p) => p.name)).toEqual(['Mon set', 'Réserve']);
    backend.expectNone(DEMO_DATA_URL);

    await expect(firstValueFrom(http.get('/api/explore/sources'))).rejects.toMatchObject({
      status: 404,
    });
  });

  it('sort de la démo à la déconnexion', async () => {
    TestBed.inject(DemoSession).start();
    const out = firstValueFrom(http.post('/api/auth/logout', null));
    backend.expectOne(DEMO_DATA_URL).flush(DEMO_TEST_DATA);
    await out;

    expect(TestBed.inject(DemoSession).active()).toBe(false);
  });
});
