import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { BeatGrid } from './api/catalog.service';
import {
  AUDIO_CONTEXT_FACTORY,
  AUDIO_FACTORY,
  AUDIO_LOADER,
  AudioPlayerService,
  TRANSITION,
} from './audio-player.service';

/** Faux élément audio : on règle à la main sa durée, sa position et ses événements. */
class FakeAudio {
  src = '';
  preload = '';
  volume = 1;
  currentTime = 0;
  duration = Number.NaN;
  paused = true;
  ended = false;
  refusePlay = false;
  private readonly listeners = new Map<string, (() => void)[]>();

  /** Enregistre un écouteur. */
  addEventListener(event: string, listener: () => void): void {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);
  }

  /** Comme le vrai : retirer src vide la source. */
  removeAttribute(name: string): void {
    if (name === 'src') {
      this.src = '';
    }
  }

  /** Démarre la lecture, ou la refuse comme un navigateur qui bloque la lecture automatique. */
  play(): Promise<void> {
    if (this.refusePlay) {
      return Promise.reject(new Error('NotAllowedError'));
    }
    this.paused = false;
    return Promise.resolve();
  }

  /** Met en pause. */
  pause(): void {
    this.paused = true;
  }

  /** Déclenche un événement. */
  emit(event: string): void {
    for (const listener of this.listeners.get(event) ?? []) {
      listener();
    }
  }
}

/** Faux paramètre audio (gain) : note les rampes programmées. */
class FakeParam {
  value = 1;
  readonly events: string[] = [];

  /** Note une valeur posée à un instant. */
  setValueAtTime(value: number, when: number): void {
    this.events.push(`${value}@${when.toFixed(2)}`);
  }

  /** Note une rampe jusqu'à un instant. */
  linearRampToValueAtTime(value: number, when: number): void {
    this.events.push(`→${value}@${when.toFixed(2)}`);
  }
}

/** Fausse source Web Audio : note ses départs et arrêts. */
class FakeSource {
  buffer: unknown = null;
  readonly playbackRate = new FakeParam();
  started: [number, number] | null = null;
  stoppedAt: number | null = null;
  disconnected = false;

  /** Branche la source (renvoie la destination, comme le vrai). */
  connect<T>(node: T): T {
    return node;
  }

  /** Note le départ : instant de l'horloge audio et position dans l'extrait. */
  start(when: number, offset: number): void {
    this.started = [when, offset];
  }

  /** Note l'arrêt. */
  stop(when = -1): void {
    this.stoppedAt = when;
  }

  /** Débranche la source. */
  disconnect(): void {
    this.disconnected = true;
  }
}

/** Faux contexte Web Audio : horloge réglée à la main, extraits « décodés » sans rien lire. */
class FakeAudioContext {
  currentTime = 100;
  state = 'running';
  readonly destination = {};
  readonly sources: FakeSource[] = [];
  readonly gains: { gain: FakeParam; connect: <T>(node: T) => T }[] = [];

  /** Renvoie un faux extrait décodé. */
  decodeAudioData(data: ArrayBuffer): Promise<unknown> {
    return Promise.resolve({ bytes: data.byteLength });
  }

  /** Nouvelle fausse source. */
  createBufferSource(): FakeSource {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }

  /** Nouveau faux gain. */
  createGain(): { gain: FakeParam; connect: <T>(node: T) => T } {
    const gain = { gain: new FakeParam(), connect: <T>(node: T) => node };
    this.gains.push(gain);
    return gain;
  }

  /** Réveille le contexte. */
  resume(): Promise<void> {
    return Promise.resolve();
  }
}

/** Réponse de l'API pour un extrait qui expire dans 15 min (avec ses temps, s'ils sont donnés). */
function preview(
  url: string,
  grid: BeatGrid | null = null,
): { url: string; expires_at: string; beat_grid: BeatGrid | null } {
  return { url, expires_at: new Date(Date.now() + 15 * 60_000).toISOString(), beat_grid: grid };
}

/** Temps réguliers à ce BPM, sur 30 s, à partir de `first`. */
function grid(bpm: number, first = 0.45): BeatGrid {
  const beats: number[] = [];
  for (let t = first; t < 30; t += 60 / bpm) {
    beats.push(t);
  }
  return { bpm, beats };
}

describe('AudioPlayerService', () => {
  let http: HttpTestingController;
  let audios: FakeAudio[];
  let player: AudioPlayerService;
  let context: FakeAudioContext | null;
  let load: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    audios = [];
    context = new FakeAudioContext();
    load = vi.fn().mockResolvedValue(new ArrayBuffer(8));
    TestBed.configureTestingModule({
      providers: [
        { provide: AUDIO_CONTEXT_FACTORY, useValue: () => context },
        { provide: AUDIO_LOADER, useValue: load },
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AUDIO_FACTORY,
          useValue: () => {
            const audio = new FakeAudio();
            audios.push(audio);
            return audio as unknown as HTMLAudioElement;
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    player = TestBed.inject(AudioPlayerService);
  });

  afterEach(() => {
    player.stop();
    vi.useRealTimers();
    http.verify();
  });

  /** Répond à la demande d'URL de ce morceau (avec ses temps, s'ils sont donnés). */
  function answer(
    trackId: string,
    url = `https://cdn/${trackId}.mp3`,
    beats: BeatGrid | null = null,
  ): void {
    http.expectOne(`/api/tracks/${trackId}/preview`).flush(preview(url, beats));
  }

  /** Laisse les promesses (play) se résoudre. */
  const flush = () => Promise.resolve();

  it('lit un morceau, le met en pause, le reprend', async () => {
    player.toggle('a');
    expect(player.state()).toBe('loading');
    answer('a');
    await flush();
    expect(audios[0].src).toBe('https://cdn/a.mp3');
    expect(player.state()).toBe('playing');

    player.toggle('a');
    expect([audios[0].paused, player.state()]).toEqual([true, 'paused']);
    player.toggle('a');
    await flush();
    expect(player.state()).toBe('playing');
    expect(audios.length).toBe(1); // pas de nouvel élément, pas de nouvel appel
  });

  it('ne joue qu’un son à la fois', async () => {
    player.toggle('a');
    answer('a');
    await flush();
    player.toggle('b');
    answer('b');
    await flush();

    expect(audios[0].paused).toBe(true);
    expect(audios[0].src).toBe('');
    expect(player.current()).toEqual({ kind: 'track', trackId: 'b' });
  });

  it('réutilise une URL encore valable, et redemande une URL bientôt expirée', async () => {
    player.toggle('a');
    answer('a');
    player.toggle('b');
    http
      .expectOne('/api/tracks/b/preview')
      .flush({ url: 'https://cdn/b.mp3', expires_at: new Date(Date.now() + 60_000).toISOString() });
    await flush();

    player.toggle('a'); // encore valable : pas d'appel
    http.expectNone('/api/tracks/a/preview');
    player.toggle('b'); // expire dans moins de 2 min : redemandée
    answer('b');
  });

  it('redemande une fois une URL expirée pendant l’écoute, puis abandonne', async () => {
    player.toggle('a');
    answer('a');
    await flush();
    audios[0].currentTime = 12;

    audios[0].emit('error'); // le CDN répond 403
    answer('a', 'https://cdn/a-neuf.mp3');
    await flush();
    expect([audios[0].src, audios[0].currentTime]).toEqual(['https://cdn/a-neuf.mp3', 12]);
    expect(player.state()).toBe('playing');

    audios[0].emit('error');
    expect(player.error()).toEqual({
      trackId: 'a',
      message: "L'extrait n'a pas pu être lu.",
      final: false,
    });
    expect(player.current()).toBeNull();
  });

  it('signale l’absence d’extrait (définitive) et Deezer indisponible (réessayable)', () => {
    player.toggle('a');
    http
      .expectOne('/api/tracks/a/preview')
      .flush(
        { detail: "Pas d'extrait : Deezer n'en propose pas", reason: 'no_preview' },
        { status: 404, statusText: '' },
      );
    expect(player.error()).toEqual({
      trackId: 'a',
      message: "Pas d'extrait : Deezer n'en propose pas",
      final: true,
    });

    player.toggle('b');
    http
      .expectOne('/api/tracks/b/preview')
      .flush({ detail: 'Deezer est indisponible' }, { status: 503, statusText: '' });
    expect(player.error()?.final).toBe(false);
  });

  it('transforme un refus de lecture du navigateur en message', async () => {
    player.toggle('a');
    const req = http.expectOne('/api/tracks/a/preview');
    req.flush(preview('https://cdn/a.mp3'));
    audios[0].refusePlay = true;
    audios[0].emit('error'); // force un nouvel essai de lecture
    answer('a');
    await flush();
    await flush();
    expect(player.error()?.message).toContain('refusé la lecture');
  });

  it('ignore les événements tardifs d’un extrait arrêté', async () => {
    player.toggle('a');
    answer('a');
    await flush();
    player.stop();

    audios[0].emit('error');
    audios[0].emit('ended');
    expect(player.error()).toBeNull();
  });

  describe('enchaînement', () => {
    /** Lance l'enchaînement a -> b, A dure `duration` secondes. */
    async function startTransition(duration = 30): Promise<[FakeAudio, FakeAudio]> {
      vi.useFakeTimers();
      player.toggleTransition('a', 'b');
      answer('a');
      answer('b');
      const [a, b] = audios;
      a.duration = duration;
      a.emit('loadedmetadata');
      await flush();
      return [a, b];
    }

    /** Place A à `t` secondes puis laisse passer un intervalle. */
    function at(a: FakeAudio, t: number): void {
      a.currentTime = t;
      vi.advanceTimersByTime(TRANSITION.tickMs);
    }

    it('joue les 10 dernières s de A, fond B pendant 4 s, puis 12 s de B', async () => {
      const [a, b] = await startTransition();
      expect(a.currentTime).toBe(20);
      expect(b.preload).toBe('auto'); // préchargé tout de suite
      expect(b.volume).toBe(0);

      at(a, 25.9);
      expect(b.paused).toBe(true);
      at(a, 26);
      expect([b.paused, b.currentTime]).toEqual([false, 0]);
      at(a, 28); // milieu du fondu : volumes croisés
      expect([a.volume, b.volume]).toEqual([0.5, 0.5]);
      at(a, 30);
      expect([a.volume, b.volume, a.paused]).toEqual([0, 1, true]);

      b.currentTime = TRANSITION.nextSeconds;
      vi.advanceTimersByTime(TRANSITION.tickMs);
      expect(player.current()).toBeNull(); // B s'arrête
      expect(player.lastFinished()).toEqual({ fromId: 'a', toId: 'b' }); // invite à le noter
    });

    it('s’adapte à un extrait plus court que 30 s', async () => {
      const [a] = await startTransition(20);
      expect(a.currentTime).toBe(10);
    });

    it('un second clic arrête l’enchaînement', async () => {
      const [a, b] = await startTransition();
      player.toggleTransition('a', 'b');
      expect([a.paused, b.paused, player.current()]).toEqual([true, true, null]);
    });

    describe('calé sur le tempo', () => {
      /** Laisse se résoudre les promesses en chaîne (téléchargement, décodage). */
      async function settle(): Promise<void> {
        for (let i = 0; i < 10; i += 1) {
          await Promise.resolve();
        }
      }

      /** Lance l'enchaînement a -> b avec ces temps, et attend que tout soit programmé. */
      async function startSynced(gridA: BeatGrid, gridB: BeatGrid): Promise<void> {
        vi.useFakeTimers();
        player.toggleTransition('a', 'b');
        answer('a', 'https://cdn/a.mp3', gridA);
        answer('b', 'https://cdn/b.mp3', gridB);
        await settle();
      }

      it('pose le premier temps de B sur un temps de A, B au tempo de A, puis invite à noter', async () => {
        const gridA = grid(124.1);
        await startSynced(gridA, grid(124.9, 0.511));

        const ctx = context as FakeAudioContext;
        const [a, b] = ctx.sources;
        const beatA = gridA.beats[gridA.beats.length - 2 - 8];
        expect(load.mock.calls).toEqual([['https://cdn/a.mp3'], ['https://cdn/b.mp3']]);
        expect(audios).toEqual([]); // aucun élément <audio> : tout passe par Web Audio
        expect([player.transitionMode(), player.state()]).toEqual(['synced', 'playing']);
        const begin = 100.15;
        expect(a.started?.[0]).toBeCloseTo(begin);
        expect(a.started?.[1]).toBeCloseTo(beatA - 6);
        expect(b.started?.[0]).toBeCloseTo(begin + 6); // B part quand A atteint beatA
        expect(b.started?.[1]).toBe(0.511); // depuis son premier temps
        expect(b.playbackRate.value).toBeCloseTo(124.1 / 124.9, 6);
        const fadeEnd = begin + 6 + (8 * 60) / 124.1;
        expect(ctx.gains.map((g) => g.gain.events)).toEqual([
          [`1@${(begin + 6).toFixed(2)}`, `→0@${fadeEnd.toFixed(2)}`],
          [`0@${(begin + 6).toFixed(2)}`, `→1@${fadeEnd.toFixed(2)}`],
        ]);

        ctx.currentTime = fadeEnd + 8;
        vi.advanceTimersByTime(TRANSITION.tickMs);
        expect(player.current()).toBeNull();
        expect(player.lastFinished()).toEqual({ fromId: 'a', toId: 'b' });
        expect([a.disconnected, b.disconnected]).toEqual([true, true]);
      });

      it('un second clic coupe les deux sources', async () => {
        await startSynced(grid(128), grid(127));
        player.toggleTransition('a', 'b');
        const [a, b] = (context as FakeAudioContext).sources;
        expect([a.stoppedAt, b.stoppedAt, player.current()]).toEqual([-1, -1, null]);
      });

      it('tempos trop éloignés ou temps inconnus : fondu simple', async () => {
        await startSynced(grid(128), grid(124)); // 3 %
        expect([player.transitionMode(), audios.length]).toEqual(['fade', 2]);
        player.stop();

        player.toggleTransition('c', 'd');
        answer('c');
        answer('d', 'https://cdn/d.mp3', grid(128));
        expect(player.transitionMode()).toBe('fade');
      });

      it('navigateur sans Web Audio : fondu simple', async () => {
        context = null;
        await startSynced(grid(128), grid(127));
        expect([player.transitionMode(), audios.length]).toEqual(['fade', 2]);
      });

      it('repli sur le fondu simple si un extrait ne se télécharge pas', async () => {
        load.mockRejectedValueOnce(new Error('HTTP 403'));
        await startSynced(grid(128), grid(127));
        expect([player.transitionMode(), audios.length]).toEqual(['fade', 2]);
        expect((context as FakeAudioContext).sources).toEqual([]);
      });
    });

    it('dit lequel des deux morceaux n’a pas d’extrait', () => {
      player.toggleTransition('a', 'b');
      answer('a');
      http
        .expectOne('/api/tracks/b/preview')
        .flush({ detail: "Pas d'extrait" }, { status: 404, statusText: '' });
      expect(player.error()).toEqual({ trackId: 'b', message: "Pas d'extrait", final: true });
    });
  });
});
