import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { apiErrorMessage, apiErrorReason } from './api/api-error';
import { TrackVideo, VideoService } from './api/video.service';
import { YOUTUBE_API, YouTubePlayer } from './youtube-api';

/** État du lecteur. */
export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused';

/** Échec de lecture d'un morceau ; `needsLink` : il lui faut une (autre) vidéo. */
export interface PlayError {
  trackId: string;
  message: string;
  needsLink: boolean;
}

/** États annoncés par le lecteur YouTube (les autres sont ignorés). */
const STATE = { ended: 0, playing: 1, paused: 2 } as const;
/** Erreurs où le propriétaire refuse la lecture hors de YouTube. */
const EMBED_REFUSED = [101, 150];
/** Identifiant mal formé (2), vidéo supprimée ou privée (100). */
const NOT_FOUND = [2, 100];
const PROGRESS_EVERY_MS = 250;
/** Sans lecture au bout de ce temps, on propose de cliquer sur la vidéo (lecture automatique refusée). */
const SLOW_START_MS = 4_000;
/** Au-delà, le lecteur ne se chargera plus (bloqueur, connexion) : on le dit, et le clic suivant en crée un neuf. */
const READY_MAX_MS = 10_000;

/**
 * Lecteur de toute l'application : un seul son à la fois, par le lecteur YouTube.
 *
 * Rien n'est demandé à YouTube avant la première écoute. `VideoPlayerComponent` donne le cadre et le montre tant
 * qu'un morceau est en cours : YouTube interdit d'écouter une vidéo cachée.
 */
@Injectable({ providedIn: 'root' })
export class AudioPlayerService {
  private readonly videos = inject(VideoService);
  private readonly loadApi = inject(YOUTUBE_API);

  /** Identifiant du morceau en cours (chargé, joué ou en pause), ou null. */
  readonly current = signal<string | null>(null);
  readonly state = signal<PlayerState>('idle');
  /** Avancement de ce qui joue, de 0 à 1. */
  readonly progress = signal(0);
  /** Dernier échec, ou null. */
  readonly error = signal<PlayError | null>(null);
  /** Vrai si la vidéo demandée tarde à partir. */
  readonly slow = signal(false);
  /** Vrai si le navigateur attend un clic pour lancer le son ; ▶ ou la vidéo la font partir. */
  readonly needsClick = signal(false);

  private frame: HTMLElement | null = null;
  private ready: Promise<YouTubePlayer> | null = null;
  private player: YouTubePlayer | null = null;
  /** Numéro du dernier lecteur créé (un lecteur abandonné ne doit plus rien changer). */
  private creation = 0;
  private request: Subscription | undefined;
  private progressTimer: ReturnType<typeof setInterval> | undefined;
  private slowTimer: ReturnType<typeof setTimeout> | undefined;
  /** Numéro de la lecture en cours, et de celle dont la vidéo est dans le lecteur (réponses tardives ignorées). */
  private session = 0;
  private loadedSession = -1;
  /** Dernière vidéo demandée au lecteur. */
  private video: TrackVideo | null = null;

  /** Indique dans quel élément poser le lecteur. */
  attach(frame: HTMLElement): void {
    this.frame = frame;
  }

  /** Retire le lecteur de la page. */
  detach(): void {
    this.stop();
    this.removePlayer();
    this.frame = null;
  }

  /** Enlève le lecteur ; la prochaine lecture en créera un neuf. */
  private removePlayer(): void {
    this.creation += 1;
    this.player?.destroy();
    this.player = null;
    this.ready = null;
  }

  /** Lit le morceau, ou le met en pause / le reprend s'il est déjà en cours. */
  toggle(trackId: string): void {
    if (this.current() !== trackId) {
      const session = this.begin(trackId);
      this.request = this.videos.find(trackId).subscribe({
        next: (video) => void this.load(session, video),
        error: (err: HttpErrorResponse) =>
          this.fail(
            apiErrorMessage(err, "Impossible d'obtenir la vidéo."),
            apiErrorReason(err) !== null,
          ),
      });
    } else if (this.state() === 'playing') {
      this.player?.pauseVideo();
    } else if (this.state() === 'paused') {
      this.player?.playVideo();
    }
  }

  /** Lit cette vidéo pour ce morceau, depuis le début (elle vient d'être choisie). */
  play(trackId: string, videoId: string): void {
    void this.load(this.begin(trackId), { video_id: videoId, origin: 'manual' });
  }

  /** Arrête tout, et oublie le dernier échec. */
  stop(): void {
    this.reset();
    this.current.set(null);
    this.state.set('idle');
    this.player?.stopVideo();
  }

  /** Remet à zéro ce qui dépend de la lecture en cours. */
  private reset(): void {
    this.session += 1;
    this.request?.unsubscribe();
    clearInterval(this.progressTimer);
    clearTimeout(this.slowTimer);
    this.progress.set(0);
    this.slow.set(false);
    this.needsClick.set(false);
    this.error.set(null);
  }

  /** Prépare une nouvelle lecture et coupe l'ancienne ; renvoie son numéro. */
  private begin(trackId: string): number {
    this.reset();
    if (this.current() !== null) {
      this.player?.pauseVideo();
    }
    this.current.set(trackId);
    this.state.set('loading');
    return this.session;
  }

  /** Charge la vidéo, sauf si un autre morceau a été choisi entre-temps. */
  private async load(session: number, video: TrackVideo): Promise<void> {
    try {
      this.ready ??= this.create();
      const player = await this.ready;
      if (session === this.session) {
        this.loadedSession = session;
        this.video = video;
        this.slowTimer = setTimeout(() => this.slow.set(true), SLOW_START_MS);
        player.loadVideoById(video.video_id);
      }
    } catch {
      this.ready = null;
      if (session === this.session) {
        this.fail("Le lecteur YouTube n'a pas pu se charger (connexion, ou bloqueur ?).", false);
      }
    }
  }

  /** Crée le lecteur et attend qu'il soit prêt ; abandonne au bout de READY_MAX_MS. */
  private create(): Promise<YouTubePlayer> {
    const creation = ++this.creation;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (creation === this.creation) {
          this.removePlayer();
        }
        reject(new Error('Lecteur YouTube trop long à charger'));
      }, READY_MAX_MS);
      this.build(creation)
        .then(resolve, reject)
        .finally(() => clearTimeout(timer));
    });
  }

  /** Pose le lecteur dans son cadre, une fois l'API de YouTube chargée. */
  private async build(creation: number): Promise<YouTubePlayer> {
    const api = await this.loadApi();
    const frame = this.frame;
    if (frame === null || creation !== this.creation) {
      throw new Error('Pas de cadre pour la vidéo, ou lecteur abandonné');
    }
    // YouTube remplace cet élément par son iframe : il ne doit pas appartenir au gabarit.
    const place = document.createElement('div');
    frame.replaceChildren(place);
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
          onAutoplayBlocked: () => this.onAutoplayBlocked(),
        },
      });
      this.player = player;
    });
  }

  /** Suit l'état du lecteur, y compris quand on clique directement dans la vidéo. */
  private onState(state: number): void {
    if (this.loadedSession !== this.session) {
      return; // annonce de la vidéo d'avant
    }
    if (state === STATE.playing) {
      clearTimeout(this.slowTimer);
      this.slow.set(false);
      this.needsClick.set(false);
      this.state.set('playing');
      clearInterval(this.progressTimer);
      this.progressTimer = setInterval(() => this.updateProgress(), PROGRESS_EVERY_MS);
    } else if (state === STATE.paused) {
      clearInterval(this.progressTimer);
      this.state.set('paused');
    } else if (state === STATE.ended) {
      this.stop();
    }
  }

  /** Le navigateur attend un clic : le morceau passe en pause, et ▶ le relance. */
  private onAutoplayBlocked(): void {
    if (this.loadedSession !== this.session) {
      return; // annonce de la vidéo d'avant
    }
    clearTimeout(this.slowTimer);
    this.slow.set(false);
    this.needsClick.set(true);
    this.state.set('paused');
  }

  /** Relève où en est la vidéo. */
  private updateProgress(): void {
    const duration = this.player?.getDuration() ?? 0;
    const position = this.player?.getCurrentTime() ?? 0;
    this.progress.set(duration > 0 ? Math.min(1, position / duration) : 0);
  }

  /** Essaie la vidéo suivante si celle-ci est bloquée, sinon traduit l'erreur de YouTube en phrase lisible. */
  private onError(code: number): void {
    if (this.loadedSession !== this.session) {
      return;
    }
    // Après un refus, le même lecteur ne signale plus toujours les suivants (mesuré le 13/12/2026).
    this.loadedSession = -1;
    this.removePlayer();
    const unplayable = EMBED_REFUSED.includes(code) || NOT_FOUND.includes(code);
    if (unplayable && this.video?.origin === 'search') {
      this.tryNext(this.video.video_id);
    } else if (EMBED_REFUSED.includes(code)) {
      this.fail('Cette vidéo ne peut pas être lue hors de YouTube.', true);
    } else if (NOT_FOUND.includes(code)) {
      this.fail("Cette vidéo n'existe plus ou est privée.", true);
    } else {
      this.fail("La vidéo n'a pas pu être lue.", false);
    }
  }

  /** Remplace la vidéo bloquée du morceau en cours par la suivante, et la lit. */
  private tryNext(blocked: string): void {
    const trackId = this.current();
    if (trackId === null) {
      return;
    }
    const session = this.begin(trackId);
    this.request = this.videos.next(trackId, blocked).subscribe({
      next: (video) => void this.load(session, video),
      error: (err: HttpErrorResponse) =>
        this.fail(
          apiErrorMessage(err, "Impossible d'obtenir une autre vidéo."),
          apiErrorReason(err) !== null,
        ),
    });
  }

  /** Arrête la lecture et note l'échec du morceau en cours. */
  private fail(message: string, needsLink: boolean): void {
    const trackId = this.current();
    this.stop();
    if (trackId !== null) {
      this.error.set({ trackId, message, needsLink });
    }
  }
}
