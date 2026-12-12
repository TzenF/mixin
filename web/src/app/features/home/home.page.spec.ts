import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CatalogTrack } from '../../core/api/catalog.service';
import {
  PlaylistDetail,
  PlaylistItem,
  PlaylistSummary,
  Transition,
} from '../../core/api/playlist.service';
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

  /** Playlist de test complète, avec ses morceaux. */
  function detail(id: string, name: string, items: PlaylistItem[]): PlaylistDetail {
    return { ...FAKE_PLAYLIST, id, name, items, spotify_export: null, undo: null };
  }

  /** Répond à la session (connectée), à mes playlists et au compte des analyses en attente. */
  function connect(
    fixture: ComponentFixture<HomePage>,
    playlists: PlaylistSummary[],
    pending = 0,
  ): void {
    http
      .expectOne('/api/auth/me')
      .flush({ id: 'u', display_name: 'Katia', spotify_connected: true });
    http.expectOne('/api/playlists').flush(playlists);
    const req = http.expectOne((r) => r.url === '/api/tracks');
    expect(req.request.params.get('status')).toBe('pending');
    expect(req.request.params.get('limit')).toBe('1');
    req.flush({ total: pending, items: [] });
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('sans session : bouton de connexion, pas de set', () => {
    const fixture = render();
    http.expectOne('/api/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(byTestId(fixture, 'connect-spotify')).not.toBeNull();
    expect(byTestId(fixture, 'greeting')).toBeNull();
    expect(byTestId(fixture, 'resume')).toBeNull();
  });

  it('sans playlist : propose d’en importer une', () => {
    const fixture = render();
    connect(fixture, []);
    expect(byTestId(fixture, 'import-playlist')?.getAttribute('href')).toBe('/spotify');
    expect(byTestId(fixture, 'others')).toBeNull();
  });

  it('montre ma dernière playlist sur le vinyle quand aucune n’est en cours', () => {
    const fixture = render();
    const recent = { ...FAKE_PLAYLIST, id: 'recent', name: 'Vib' };
    connect(fixture, [recent, FAKE_PLAYLIST], 12);
    http
      .expectOne('/api/playlists/recent')
      .flush(detail('recent', 'Vib', [item(1, true), item(2, false), item(3, false)]));
    fixture.detectChanges();

    expect(byTestId(fixture, 'greeting')?.textContent).toContain('Salut Katia');
    expect(byTestId(fixture, 'greeting')?.textContent).toContain('ta dernière playlist');
    const text = byTestId(fixture, 'resume')?.textContent;
    expect(text).toContain('Vib');
    expect(text).toContain('3 morceaux');
    expect(text).toContain('9 min');
    expect(text).toContain('124 à 124 BPM');
    expect(byTestId(fixture, 'set-disc')).not.toBeNull();
    const refused = byTestId(fixture, 'refused')?.textContent;
    expect(refused).toContain('Morceau 1 → Morceau 2');
    expect(refused).toContain('tonalité incompatible');
    expect(refused).not.toContain('⚠');
    expect(byTestId(fixture, 'other-playlist')?.textContent).toBe('Set en cours');
    expect(byTestId(fixture, 'pending-count')?.textContent).toContain('12 morceaux en attente');
  });

  it('montre la playlist en cours plutôt que la plus récente', () => {
    const fixture = render();
    currentPlaylist.select(FAKE_PLAYLIST.id);
    connect(fixture, [{ ...FAKE_PLAYLIST, id: 'recent', name: 'Vib' }, FAKE_PLAYLIST]);
    http
      .expectOne(`/api/playlists/${FAKE_PLAYLIST.id}`)
      .flush(detail(FAKE_PLAYLIST.id, 'Set en cours', [item(1, false)]));
    fixture.detectChanges();

    expect(currentPlaylist.refreshCount).toBe(1);
    expect(byTestId(fixture, 'greeting')?.textContent).toContain('ton set en cours');
    expect(byTestId(fixture, 'resume-link')?.textContent).toContain('Reprendre mon set');
    expect(byTestId(fixture, 'resume-link')?.getAttribute('href')).toBe(
      `/playlists/${FAKE_PLAYLIST.id}`,
    );
    expect(byTestId(fixture, 'nothing-to-fix')).not.toBeNull();
    expect(byTestId(fixture, 'pending-count')).toBeNull();
  });
});
