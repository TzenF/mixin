import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AccessService } from './access.service';

describe('AccessService', () => {
  let http: HttpTestingController;
  let access: AccessService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    access = TestBed.inject(AccessService);
  });

  afterEach(() => http.verify());

  it('est complet en local, pour mon compte', () => {
    access.load();
    http.expectOne('/api/mode').flush({ showcase: false });
    http
      .expectOne('/api/auth/me')
      .flush({ id: 'u', display_name: 'K', spotify_connected: true, demo: false });

    expect(access.limited()).toBe(false);
  });

  it('est réduit sur la vitrine, même sans personne de connecté', () => {
    access.load();
    http.expectOne('/api/mode').flush({ showcase: true });
    http.expectOne('/api/auth/me').flush(null, { status: 401, statusText: '' });

    expect(access.showcase()).toBe(true);
    expect(access.demo()).toBe(false);
    expect(access.limited()).toBe(true);
  });

  it('est réduit pour un visiteur de la démo, même en local', () => {
    access.load();
    http.expectOne('/api/mode').flush({ showcase: false });
    http
      .expectOne('/api/auth/me')
      .flush({ id: 'v', display_name: 'V', spotify_connected: false, demo: true });

    expect(access.limited()).toBe(true);
  });
});
