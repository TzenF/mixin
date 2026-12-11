import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogTrack } from '../../core/api/catalog.service';
import { PlaylistDetail, PlaylistItem, Transition } from '../../core/api/playlist.service';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import {
  FAKE_PLAYLIST,
  FakeCurrentPlaylistService,
} from '../../core/current-playlist.service.fake';
import { HomePage } from './home.page';

/** Enchaînement refusé : tonalités trop éloignées. */
const REFUSED: Transition = {
  key_move: null,
  key_distance: 5,
  half_double: false,
  bpm_diff: 0,
  bpm_change: 0,
  tempo_ok: true,
  same_mode: false,
  compatible: false,
};

/** Morceau d'une playlist de test (3 min), avec ou sans enchaînement refusé vers le suivant. */
function item(id: number, refused: boolean): PlaylistItem {
  const track: CatalogTrack = {
    id: `t${id}`,
    title: `Morceau ${id}`,
    artists: ['FISHER'],
    bpm: 124,
    camelot: '6A',
    bpm_source: 'essentia',
    key_source: 'essentia',
    key_confidence: 0.6,
    analysis_status: 'done',
    favorite: false,
    mine: true,
    duration_ms: 180_000,
  };
  return {
    item_id: id,
    position: id,
    track,
    transition_to_next: refused ? REFUSED : null,
    my_rating: null,
  };
}

describe('HomePage', () => {
  let http: HttpTestingController;
  let currentPlaylist: FakeCurrentPlaylistService;

  /** Affiche l'accueil (la session est demandée tout de suite). */
  function render(): ComponentFixture<HomePage> {
    currentPlaylist = new FakeCurrentPlaylistService();
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CurrentPlaylistService, useValue: currentPlaylist },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    return fixture;
  }

  /** Élément portant ce data-testid, ou null. */
  function byTestId(fixture: ComponentFixture<HomePage>, id: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);
  }

  /** Répond à la session (connectée) puis au compte des analyses en attente. */
  async function connect(fixture: ComponentFixture<HomePage>, pending: number): Promise<void> {
    http
      .expectOne('/api/auth/me')
      .flush({ id: 'u', display_name: 'Katia', spotify_connected: true });
    const req = http.expectOne((r) => r.url === '/api/tracks');
    expect(req.request.params.get('status')).toBe('pending');
    expect(req.request.params.get('limit')).toBe('1');
    req.flush({ total: pending, items: [] });
    fixture.detectChanges();
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('propose un lien vers chaque page', () => {
    const fixture = render();
    http.expectOne('/api/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    const hrefs = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="home-links"] a'),
    ).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual([
      '/catalog',
      '/explore',
      '/playlists',
      '/library',
      '/spotify',
      '/status',
    ]);
  });

  it('sans session : bouton de connexion, ni salut ni tuiles', () => {
    const fixture = render();
    http.expectOne('/api/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(byTestId(fixture, 'connect-spotify')).not.toBeNull();
    expect(byTestId(fixture, 'greeting')).toBeNull();
    expect(byTestId(fixture, 'resume')).toBeNull();
  });

  it('connectée : salue, compte les analyses et invite à choisir une playlist', async () => {
    const fixture = render();
    await connect(fixture, 12);
    expect(byTestId(fixture, 'greeting')?.textContent).toContain('Salut Katia');
    expect(byTestId(fixture, 'open-catalog')).not.toBeNull();
    expect(byTestId(fixture, 'pending-count')?.textContent).toContain('12 en attente');
    expect(byTestId(fixture, 'resume')?.textContent).toContain('Choisis une playlist en cours');
    expect(currentPlaylist.refreshCount).toBe(1);
  });

  it('dit « Tout est analysé » quand rien n’attend', async () => {
    const fixture = render();
    await connect(fixture, 0);
    expect(byTestId(fixture, 'pending-count')?.textContent).toContain('Tout est analysé');
  });

  it('résume la playlist en cours : morceaux, durée, enchaînements à réparer', async () => {
    const fixture = render();
    await connect(fixture, 0);
    currentPlaylist.select(FAKE_PLAYLIST.id);
    fixture.detectChanges();
    const detail: PlaylistDetail = {
      ...FAKE_PLAYLIST,
      items: [item(1, true), item(2, false), item(3, false)],
      spotify_export: null,
      undo: null,
    };
    http.expectOne(`/api/playlists/${FAKE_PLAYLIST.id}`).flush(detail);
    fixture.detectChanges();

    expect(byTestId(fixture, 'resume-link')?.textContent).toContain('Set en cours');
    expect(byTestId(fixture, 'resume')?.textContent).toContain('3 morceaux · 9 min');
    expect(byTestId(fixture, 'resume-warn')?.textContent).toContain('1 enchaînement à réparer');
  });
});
