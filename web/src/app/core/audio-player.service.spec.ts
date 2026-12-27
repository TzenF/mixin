import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AudioPlayerService } from './audio-player.service';
import { YOUTUBE_API, YouTubeApi } from './youtube-api';
import { FakeYouTubePlayer } from './youtube-api.fake';

describe('AudioPlayerService', () => {
  let player: AudioPlayerService;
  let http: HttpTestingController;

  /** Prépare le lecteur avec un faux YouTube (ou celui donné). */
  function setup(
    api: () => Promise<YouTubeApi> = () => Promise.resolve({ Player: FakeYouTubePlayer }),
  ): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: YOUTUBE_API, useValue: api },
      ],
    });
    player = TestBed.inject(AudioPlayerService);
    http = TestBed.inject(HttpTestingController);
    player.attach(document.createElement('div'));
  }

  /** Laisse les promesses en attente se terminer. */
  async function settle(): Promise<void> {
    for (let i = 0; i < 10; i++) {
      await Promise.resolve();
    }
  }

  /** Lance un morceau et répond à la demande de sa vidéo. */
  async function play(trackId: string): Promise<void> {
    player.toggle(trackId);
    http
      .expectOne(`/api/tracks/${trackId}/video`)
      .flush({ video_id: `video-${trackId}`, origin: 'manual' });
    await settle();
  }

  afterEach(() => {
    vi.useRealTimers();
    player.detach();
    http.verify();
  });

  it('ne demande rien à YouTube avant la première écoute', async () => {
    const api = vi.fn(() => Promise.resolve({ Player: FakeYouTubePlayer }));
    setup(api);
    expect(api).not.toHaveBeenCalled();
    await play('a');
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('charge, joue, suit la pause faite dans la vidéo, puis reprend', async () => {
    vi.useFakeTimers();
    setup();
    await play('a');
    const youtube = FakeYouTubePlayer.last;
    expect([player.current(), player.state()]).toEqual(['a', 'loading']);
    expect(youtube.calls).toEqual(['load:video-a']);

    youtube.emit(1);
    vi.advanceTimersByTime(300);
    expect([player.state(), player.progress()]).toEqual(['playing', 0.25]);

    youtube.emit(2);
    expect(player.state()).toBe('paused');
    player.toggle('a');
    expect(youtube.calls.at(-1)).toBe('play');
    youtube.emit(1);
    player.toggle('a');
    expect(youtube.calls.at(-1)).toBe('pause');
  });

  it('change de morceau dans le même lecteur, sans écouter les annonces de l’ancien', async () => {
    setup();
    await play('a');
    const youtube = FakeYouTubePlayer.last;
    youtube.emit(1);

    player.toggle('b');
    expect(youtube.calls.at(-1)).toBe('pause'); // l'ancien se tait tout de suite
    youtube.emit(2);
    expect([player.current(), player.state()]).toEqual(['b', 'loading']);

    http.expectOne('/api/tracks/b/video').flush({ video_id: 'video-b', origin: 'search' });
    await settle();
    expect(FakeYouTubePlayer.last).toBe(youtube);
    expect(youtube.calls.at(-1)).toBe('load:video-b');
  });

  it('ignore la vidéo d’un morceau abandonné entre-temps', async () => {
    setup();
    player.toggle('a');
    const late = http.expectOne('/api/tracks/a/video');
    await play('b');
    expect(late.cancelled).toBe(true);
    expect(FakeYouTubePlayer.last.calls).toEqual(['load:video-b']);
  });

  it('s’arrête à la fin de la vidéo', async () => {
    setup();
    await play('a');
    FakeYouTubePlayer.last.emit(1);
    FakeYouTubePlayer.last.emit(0);
    expect([player.current(), player.state(), player.progress()]).toEqual([null, 'idle', 0]);
  });

  it('demande un lien quand le morceau n’a pas de vidéo, puis la joue une fois choisie', async () => {
    setup();
    player.toggle('a');
    http
      .expectOne('/api/tracks/a/video')
      .flush(
        { detail: 'Pas encore de vidéo pour ce morceau', reason: 'no_video' },
        { status: 404, statusText: 'Not Found' },
      );
    expect(player.state()).toBe('loading'); // on la cherche
    const search = http.expectOne('/api/tracks/a/video/search');
    expect(search.request.method).toBe('POST');
    search.flush(
      { detail: "YouTube n'a rien trouvé", reason: 'no_result' },
      { status: 404, statusText: 'Not Found' },
    );
    expect(player.state()).toBe('idle');
    expect(player.error()).toEqual({
      trackId: 'a',
      message: "YouTube n'a rien trouvé",
      needsLink: true,
    });

    player.play('a', 'choisie');
    await settle();
    expect(player.error()).toBeNull();
    expect(FakeYouTubePlayer.last.calls.at(-1)).toBe('load:choisie');
  });

  it('cherche la vidéo à la première écoute, puis la joue', async () => {
    setup();
    player.toggle('a');
    http
      .expectOne('/api/tracks/a/video')
      .flush({ detail: '', reason: 'no_video' }, { status: 404, statusText: 'Not Found' });
    http.expectOne('/api/tracks/a/video/search').flush({ video_id: 'trouvée', origin: 'search' });
    await settle();
    expect(FakeYouTubePlayer.last.calls).toEqual(['load:trouvée']);
  });

  it('une panne de notre serveur ne demande pas de lien', () => {
    setup();
    player.toggle('a');
    http
      .expectOne('/api/tracks/a/video')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    expect(player.error()).toMatchObject({ trackId: 'a', needsLink: false });
  });

  it('demande un autre lien quand la vidéo est bloquée ou supprimée', async () => {
    setup();
    for (const code of [2, 100, 101, 150]) {
      await play('a');
      FakeYouTubePlayer.last.emitError(code);
      expect(player.error()).toMatchObject({ trackId: 'a', needsLink: true });
      expect(player.current()).toBeNull();
    }
    await play('a');
    FakeYouTubePlayer.last.emitError(5); // panne du lecteur : le lien n'y est pour rien
    expect(player.error()?.needsLink).toBe(false);
  });

  it('essaie la vidéo suivante, dans un lecteur neuf, quand celle trouvée est bloquée', async () => {
    setup();
    player.toggle('a');
    http.expectOne('/api/tracks/a/video').flush({ video_id: 'un', origin: 'search' });
    await settle();
    const first = FakeYouTubePlayer.last;
    first.emitError(150);
    expect([player.current(), player.state(), player.error()]).toEqual(['a', 'loading', null]);
    expect(first.calls.at(-1)).toBe('destroy');

    const next = http.expectOne('/api/tracks/a/video/next');
    expect(next.request.body).toEqual({ blocked: 'un' });
    next.flush({ video_id: 'deux', origin: 'search' });
    await settle();
    expect(FakeYouTubePlayer.last).not.toBe(first);
    expect(FakeYouTubePlayer.last.calls).toEqual(['load:deux']);

    FakeYouTubePlayer.last.emitError(150);
    http
      .expectOne('/api/tracks/a/video/next')
      .flush({ detail: 'Plus rien', reason: 'blocked' }, { status: 404, statusText: 'Not Found' });
    expect(player.error()).toEqual({ trackId: 'a', message: 'Plus rien', needsLink: true });
  });

  it('signale une vidéo qui tarde à partir, jusqu’à ce qu’elle joue', async () => {
    vi.useFakeTimers();
    setup();
    await play('a');
    vi.advanceTimersByTime(3_900);
    expect(player.slow()).toBe(false);
    vi.advanceTimersByTime(200);
    expect(player.slow()).toBe(true);
    FakeYouTubePlayer.last.emit(1);
    expect(player.slow()).toBe(false);
  });

  it('attend un clic quand le navigateur refuse le son (Safari), puis ▶ lance la vidéo', async () => {
    vi.useFakeTimers();
    setup();
    await play('a');
    const youtube = FakeYouTubePlayer.last;
    youtube.blockAutoplay();
    expect(player.needsClick()).toBe(true);
    expect(player.state()).toBe('paused');
    vi.advanceTimersByTime(10_000);
    expect(player.slow()).toBe(false);
    player.toggle('a');
    youtube.emit(1);
    expect(youtube.calls).toEqual(['load:video-a', 'play']);
    expect(player.needsClick()).toBe(false);
    expect(player.state()).toBe('playing');
  });

  it('abandonne un lecteur qui ne se charge jamais, et en crée un neuf au clic suivant', async () => {
    vi.useFakeTimers();
    const api = vi
      .fn<() => Promise<YouTubeApi>>()
      .mockReturnValueOnce(new Promise<YouTubeApi>(() => undefined))
      .mockResolvedValue({ Player: FakeYouTubePlayer });
    setup(api);
    await play('a');
    vi.advanceTimersByTime(9_900);
    await settle();
    expect(player.state()).toBe('loading');
    vi.advanceTimersByTime(200);
    await settle();
    expect(player.error()?.message).toContain("n'a pas pu se charger");
    await play('a');
    expect(FakeYouTubePlayer.last.calls).toEqual(['load:video-a']);
  });

  it('explique que YouTube n’a pas pu se charger, et réessaie au clic suivant', async () => {
    const api = vi
      .fn<() => Promise<YouTubeApi>>()
      .mockRejectedValueOnce(new Error('bloqué'))
      .mockResolvedValue({ Player: FakeYouTubePlayer });
    setup(api);
    await play('a');
    expect(player.error()?.message).toContain("n'a pas pu se charger");
    await play('a');
    expect(FakeYouTubePlayer.last.calls).toEqual(['load:video-a']);
  });
});
