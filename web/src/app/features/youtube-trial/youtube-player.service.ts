import { Injectable, InjectionToken, OnDestroy, inject, signal } from '@angular/core';
import { PlayError, PlayerState } from '../../core/audio-player.service';

/** Ce qu'on utilise du lecteur YouTube (API IFrame : developers.google.com/youtube/iframe_api_reference). */
export interface YouTubePlayer {
  loadVideoById(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

/** Réglages passés à la création du lecteur. */
export interface YouTubePlayerOptions {
  host: string;
  width: string;
  height: string;
  playerVars: Record<string, string | number>;
  events: {
    onReady: () => void;
    onStateChange: (event: { data: number }) => void;
    onError: (event: { data: number }) => void;
  };
}

/** API de YouTube, une fois son script chargé. */
export interface YouTubeApi {
  Player: new (element: HTMLElement, options: YouTubePlayerOptions) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** Charge l'API de YouTube ; remplacée par un faux dans les tests. */
export const YOUTUBE_API = new InjectionToken<() => Promise<YouTubeApi>>('YOUTUBE_API', {
  providedIn: 'root',
  factory: () => loadYouTubeApi,
});

/** États annoncés par le lecteur YouTube (les autres sont ignorés). */
const STATE = { ended: 0, playing: 1, paused: 2 } as const;
/** Erreurs où le propriétaire refuse la lecture hors de YouTube. */
const EMBED_REFUSED = [101, 150];
/** Vidéo supprimée ou privée. */
const NOT_FOUND = 100;
const PROGRESS_EVERY_MS = 250;

/**
 * Lecteur YouTube qui se pilote comme `AudioPlayerService` : le disque, l'égaliseur et la lumière le suivent tel quel.
 *
 * Rien n'est demandé à YouTube avant la première écoute ; arrêter vide le lecteur, qui ne joue donc jamais caché.
 */
@Injectable()
export class YoutubePlayerService implements OnDestroy {
  private readonly loadApi = inject(YOUTUBE_API);

  /** Identifiant du morceau en cours (chargé, joué ou en pause), ou null. */
  readonly current = signal<string | null>(null);
  readonly state = signal<PlayerState>('idle');
  /** Avancement de la vidéo, de 0 à 1. */
  readonly progress = signal(0);
  /** Dernier échec, ou null. */
  readonly error = signal<PlayError | null>(null);

  private frame: HTMLElement | null = null;
  private videos: ReadonlyMap<string, string> = new Map();
  private ready: Promise<YouTubePlayer> | null = null;
  private player: YouTubePlayer | null = null;
  private timer: ReturnType<typeof setInterval> | undefined;
  private destroyed = false;

  /** Indique où poser le lecteur, et la vidéo de chaque morceau. */
  attach(frame: HTMLElement, videos: ReadonlyMap<string, string>): void {
    this.frame = frame;
    this.videos = videos;
  }

  /** Lit le morceau, ou le met en pause / le reprend s'il est déjà en cours. */
  toggle(trackId: string): void {
    if (this.current() === trackId) {
      if (this.state() === 'playing') {
        this.player?.pauseVideo();
      } else if (this.state() === 'paused') {
        this.player?.playVideo();
      }
      return;
    }
    this.current.set(trackId);
    this.state.set('loading');
    this.progress.set(0);
    this.error.set(null);
    void this.load(trackId);
  }

  /** Arrête tout. */
  stop(): void {
    clearInterval(this.timer);
    this.current.set(null);
    this.state.set('idle');
    this.progress.set(0);
    this.player?.stopVideo();
  }

  /** Quitte la page : le lecteur est retiré. */
  ngOnDestroy(): void {
    this.destroyed = true;
    clearInterval(this.timer);
    this.player?.destroy();
  }

  /** Charge la vidéo du morceau, sauf si un autre a été choisi entre-temps. */
  private async load(trackId: string): Promise<void> {
    const videoId = this.videos.get(trackId);
    if (videoId === undefined) {
      this.fail('Pas de vidéo YouTube pour ce morceau.', true);
      return;
    }
    try {
      this.ready ??= this.create();
      const player = await this.ready;
      if (this.current() === trackId) {
        player.loadVideoById(videoId);
      }
    } catch {
      this.ready = null;
      if (this.current() === trackId) {
        this.fail("Le lecteur YouTube n'a pas pu se charger (connexion, ou bloqueur ?).", false);
      }
    }
  }

  /** Crée le lecteur dans son cadre, et attend qu'il soit prêt. */
  private async create(): Promise<YouTubePlayer> {
    const api = await this.loadApi();
    const frame = this.frame;
    if (frame === null || this.destroyed) {
      throw new Error('Page quittée');
    }
    // YouTube remplace cet élément par son iframe : il ne doit pas appartenir au gabarit.
    const place = frame.appendChild(document.createElement('div'));
    return new Promise((resolve) => {
      const player = new api.Player(place, {
        host: 'https://www.youtube-nocookie.com',
        width: '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => resolve(player),
          onStateChange: (event) => this.onState(event.data),
          onError: (event) => this.onError(event.data),
        },
      });
      this.player = player;
    });
  }

  /** Suit l'état du lecteur, y compris quand on clique directement dans la vidéo. */
  private onState(state: number): void {
    if (this.current() === null) {
      return;
    }
    clearInterval(this.timer);
    if (state === STATE.playing) {
      this.state.set('playing');
      this.timer = setInterval(() => this.updateProgress(), PROGRESS_EVERY_MS);
    } else if (state === STATE.paused) {
      this.state.set('paused');
    } else if (state === STATE.ended) {
      this.stop();
    }
  }

  /** Relève où en est la vidéo. */
  private updateProgress(): void {
    const duration = this.player?.getDuration() ?? 0;
    this.progress.set(
      duration > 0 ? Math.min(1, (this.player?.getCurrentTime() ?? 0) / duration) : 0,
    );
  }

  /** Traduit l'erreur de YouTube en phrase lisible. */
  private onError(code: number): void {
    if (EMBED_REFUSED.includes(code)) {
      this.fail('Le propriétaire de cette vidéo refuse la lecture hors de YouTube.', true);
    } else if (code === NOT_FOUND) {
      this.fail('Cette vidéo a été supprimée ou est privée.', true);
    } else {
      this.fail("La vidéo n'a pas pu être lue.", false);
    }
  }

  /** Note l'échec du morceau en cours et arrête la lecture ; `final` : inutile de réessayer. */
  private fail(message: string, final: boolean): void {
    const trackId = this.current();
    if (trackId !== null) {
      this.stop();
      this.error.set({ trackId, message, final });
    }
  }
}

/** Ajoute le script de YouTube à la page (une seule fois) et attend son signal. */
function loadYouTubeApi(): Promise<YouTubeApi> {
  return new Promise((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }
    window.onYouTubeIframeAPIReady = () => (window.YT ? resolve(window.YT) : reject(new Error()));
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      script.remove();
      reject(new Error('Script YouTube bloqué'));
    };
    document.head.append(script);
  });
}
