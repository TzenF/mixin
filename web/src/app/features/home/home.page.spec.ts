import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { CatalogTrack } from '../../core/api/catalog.service';
import { PlaylistDetail, PlaylistItem, Transition } from '../../core/api/playlist.service';
import { AccessService } from '../../core/access.service';
import { FakeAccessService } from '../../core/access.service.fake';
import { AudioPlayerService } from '../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../core/audio-player.service.fake';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import {
  FAKE_PLAYLIST,
  FakeCurrentPlaylistService,
} from '../../core/current-playlist.service.fake';
import { SetDiscComponent } from '../../shared/set-disc/set-disc.component';
import { HomePage } from './home.page';

/** Saut de tempo : une rayure. */
const JUMP: Transition = {
  key_move: null,
  key_distance: 5,
  half_double: false,
  bpm_diff: 0.2,
  bpm_change: 20,
  tempo_ok: false,
  same_mode: false,
  compatible: false,
};

/** Tonalité éloignée : une information, pas une rayure. */
const FAR_KEY: Transition = { ...JUMP, bpm_diff: 0, bpm_change: 0, tempo_ok: true };

/** Morceau d'une playlist de test (3 min), avec un saut de tempo ou une tonalité éloignée vers le suivant. */
function item(id: number, jump: boolean): PlaylistItem {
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
    transition_to_next: jump ? JUMP : FAR_KEY,
    my_rating: null,
  };
}

describe('HomePage', () => {
  let http: HttpTestingController;
  let currentPlaylist: FakeCurrentPlaylistService;
  let player: FakeAudioPlayerService;

  const VIB = { ...FAKE_PLAYLIST, id: 'vib', name: 'Vib', track_count: 3 };

  /** Affiche l'accueil ; la session, les couleurs et les analyses en attente sont demandées. */
  function render(demo = false): ComponentFixture<HomePage> {
    const access = new FakeAccessService();
    access.demo.set(demo);
    currentPlaylist = new FakeCurrentPlaylistService();
    player = new FakeAudioPlayerService();
    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CurrentPlaylistService, useValue: currentPlaylist },
        { provide: AudioPlayerService, useValue: player },
        { provide: AccessService, useValue: access },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(HomePage);
    fixture.detectChanges();
    return fixture;
  }

  /** Éléments portant ce data-testid. */
  function all(fixture: ComponentFixture<HomePage>, id: string): HTMLElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`),
    );
  }

  /** Répond à la session (connectée), aux couleurs des sets et au compte des analyses en attente. */
  function connect(fixture: ComponentFixture<HomePage>, pending = 0): void {
    http
      .expectOne('/api/auth/me')
      .flush({ id: 'u', display_name: 'Katia', spotify_connected: true });
    http.expectOne('/api/playlists/keys').flush({ vib: ['6A', null] });
    const req = http.expectOne((r) => r.url === '/api/tracks');
    expect([req.request.params.get('status'), req.request.params.get('limit')]).toEqual([
      'pending',
      '1',
    ]);
    req.flush({ total: pending, items: [] });
    fixture.detectChanges();
  }

  /** Répond au chargement d'un set avec ces morceaux. */
  function flushSet(fixture: ComponentFixture<HomePage>, id: string, items: PlaylistItem[]): void {
    const detail: PlaylistDetail = {
      ...FAKE_PLAYLIST,
      id,
      name: id === 'vib' ? 'Vib' : 'Set en cours',
      items,
      spotify_export: null,
      undo: null,
    };
    http.expectOne(`/api/playlists/${id}`).flush(detail);
    fixture.detectChanges();
  }

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('sans session : bouton de connexion, pas de set', () => {
    const fixture = render();
    http.expectOne('/api/auth/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(all(fixture, 'connect-spotify').length).toBe(1);
    expect(all(fixture, 'resume').length).toBe(0);
  });

  it('sans set : propose d’en importer un', () => {
    const fixture = render();
    currentPlaylist.sets.set([]);
    connect(fixture);
    expect(all(fixture, 'import-playlist')[0].getAttribute('href')).toBe('/spotify');
    expect(all(fixture, 'others').length).toBe(0);
  });

  it('montre mon set en cours : morceaux, durée, BPM et rayures', () => {
    const fixture = render();
    currentPlaylist.sets.set([FAKE_PLAYLIST, VIB]);
    currentPlaylist.select('vib');
    connect(fixture, 12);
    flushSet(fixture, 'vib', [item(1, false), item(2, true), item(3, false)]);

    expect(currentPlaylist.refreshCount).toBe(1);
    const text = all(fixture, 'resume')[0].textContent;
    for (const part of ['Vib', '3 morceaux', '9 min', '124 à 124 BPM', '1. Morceau 1']) {
      expect(text).toContain(part);
    }
    expect(all(fixture, 'scratch-title')[0].textContent).toContain('1 rayure');
    expect(all(fixture, 'resume-link')[0].getAttribute('href')).toBe('/playlists/vib');
    expect(all(fixture, 'pending-count')[0].textContent).toContain('12 morceaux en attente');

    all(fixture, 'jump')[0].click(); // la rayure amène son morceau sous le bras
    fixture.detectChanges();
    expect(all(fixture, 'now')[0].textContent).toContain('2. Morceau 2');
  });

  it('dans la démo, propose les morceaux plutôt que l’Explorer, qui n’y tourne pas', () => {
    for (const [demo, shown, hidden] of [
      [true, 'home-catalog', 'home-explore'],
      [false, 'home-explore', 'home-catalog'],
    ] as const) {
      TestBed.resetTestingModule();
      const fixture = render(demo);
      currentPlaylist.sets.set([VIB]);
      currentPlaylist.select('vib');
      connect(fixture);
      flushSet(fixture, 'vib', [item(1, false), item(2, false)]);
      expect(all(fixture, shown).length).toBe(1);
      expect(all(fixture, hidden).length).toBe(0);
    }
  });

  it('choisir un autre disque en fait le set en cours', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const fixture = render();
    currentPlaylist.sets.set([FAKE_PLAYLIST, VIB]);
    currentPlaylist.select('current');
    connect(fixture);
    flushSet(fixture, 'current', [item(1, false), item(2, false)]);
    expect(all(fixture, 'scratch-title')[0].textContent).toContain('Aucune rayure');
    expect(all(fixture, 'other-set').map((o) => o.querySelector('.name')?.textContent)).toEqual([
      'Vib',
    ]);

    all(fixture, 'other-set')[0].click();
    fixture.detectChanges();
    expect(currentPlaylist.current()?.id).toBe('vib');
    expect(scrollTo).toHaveBeenCalled();
    flushSet(fixture, 'vib', [item(5, false)]);
    expect(all(fixture, 'resume')[0].textContent).toContain('1. Morceau 5');
    expect(all(fixture, 'other-set')[0].textContent).toContain('Set en cours');
  });

  it('écoute le morceau sous le bras, et passe au suivant en boucle', () => {
    const fixture = render();
    currentPlaylist.select('current');
    connect(fixture);
    flushSet(fixture, 'current', [item(1, false), item(2, false)]);

    all(fixture, 'previous')[0].click();
    fixture.detectChanges();
    expect(all(fixture, 'now')[0].textContent).toContain('2. Morceau 2');
    all(fixture, 'home-play')[0].click();
    fixture.detectChanges();
    expect(player.calls).toEqual(['toggle:t2']);
    expect(all(fixture, 'home-play')[0].getAttribute('aria-label')).toBe('Mettre en pause');
  });

  it('pendant l’écoute, changer de morceau lance le nouveau', () => {
    const fixture = render();
    currentPlaylist.select('current');
    connect(fixture);
    flushSet(fixture, 'current', [item(1, false), item(2, true), item(3, false)]);

    all(fixture, 'next')[0].click(); // rien ne joue : le disque tourne en silence
    expect(player.calls).toEqual([]);

    all(fixture, 'home-play')[0].click();
    all(fixture, 'next')[0].click();
    player.state.set('loading'); // clics rapprochés : la vidéo précédente n'a pas fini de charger
    all(fixture, 'previous')[0].click();
    all(fixture, 'jump')[0].click(); // déjà sous le bras : il continue
    expect(player.calls).toEqual(['toggle:t2', 'toggle:t3', 'toggle:t2']);

    fixture.debugElement.query(By.directive(SetDiscComponent)).triggerEventHandler('picked', 0);
    expect(player.calls.at(-1)).toBe('toggle:t1');
  });

  it('garde le morceau sous le bras quand la lecture s’arrête ou échoue', () => {
    const fixture = render();
    currentPlaylist.select('current');
    connect(fixture);
    flushSet(fixture, 'current', [item(1, false), item(2, false), item(3, false)]);
    all(fixture, 'previous')[0].click();
    all(fixture, 'home-play')[0].click();
    fixture.detectChanges();

    player.stop(); // vidéo introuvable, finie ou fermée
    fixture.detectChanges();
    expect(all(fixture, 'now')[0].textContent).toContain('3. Morceau 3');
  });

  it('en pause, changer de morceau ne relance pas le son', () => {
    const fixture = render();
    currentPlaylist.select('current');
    connect(fixture);
    flushSet(fixture, 'current', [item(1, false), item(2, false)]);
    all(fixture, 'home-play')[0].click();
    player.state.set('paused');
    all(fixture, 'next')[0].click();
    expect(player.calls).toEqual(['toggle:t1']);
  });

  it('dit quand le set n’a pas pu être chargé', () => {
    const fixture = render();
    currentPlaylist.select('current');
    connect(fixture);
    http.expectOne('/api/playlists/current').flush(null, { status: 500, statusText: '' });
    fixture.detectChanges();
    expect(all(fixture, 'set-error').length).toBe(1);
  });
});
