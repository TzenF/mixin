import { UnavailableComponent } from '../../shared/unavailable/unavailable.component';
import { AccessService } from '../../core/access.service';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { apiErrorMessage } from '../../core/api/api-error';
import { CatalogService, CatalogTrack } from '../../core/api/catalog.service';
import { VideoService } from '../../core/api/video.service';
import { AudioPlayerService } from '../../core/audio-player.service';

/**
 * Cadre de la vidéo YouTube, en bas de l'écran : visible tant qu'un morceau est en cours ou cherche sa vidéo.
 *
 * Posé une seule fois, dans `App`, pour que le son continue d'une page à l'autre.
 */
@Component({
  imports: [UnavailableComponent],
  selector: 'app-video-player',
  templateUrl: './video-player.component.html',
  styleUrl: './video-player.component.scss',
})
export class VideoPlayerComponent {
  protected readonly player = inject(AudioPlayerService);
  /** Vrai sur la vitrine et pour un visiteur de la démo : Spotify, Explorer et corrections cachés. */
  protected readonly limited = inject(AccessService).limited;
  private readonly catalog = inject(CatalogService);
  private readonly videos = inject(VideoService);
  private readonly dock = viewChild.required<ElementRef<HTMLElement>>('dock');
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');

  /** Morceau montré : celui en cours, ou celui dont la lecture vient d'échouer ; null = cadre caché. */
  protected readonly trackId = computed(
    () => this.player.current() ?? this.player.error()?.trackId ?? null,
  );
  /** Titre et artistes du morceau montré, ou null tant qu'ils ne sont pas connus. */
  protected readonly track = signal<CatalogTrack | null>(null);
  protected readonly playing = computed(() => this.player.state() === 'playing');

  /** Vrai si le champ du lien a été ouvert à la main ; changer de morceau le referme. */
  protected readonly editing = linkedSignal({ source: this.trackId, computation: () => false });
  protected readonly asking = computed(
    () => this.editing() || this.player.error()?.needsLink === true,
  );
  /** Pourquoi le lien collé a été refusé, ou null. */
  protected readonly linkError = linkedSignal<string | null, string | null>({
    source: this.trackId,
    computation: () => null,
  });
  protected readonly saving = signal(false);

  /** Recherche du morceau sur le site de YouTube, pour y copier un lien. */
  protected readonly searchUrl = computed(() => {
    const track = this.track();
    const words = track === null ? '' : `${track.artists.join(' ')} ${track.title}`;
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`;
  });

  constructor() {
    afterNextRender(() => this.player.attach(this.frame().nativeElement));
    inject(DestroyRef).onDestroy(() => this.player.detach());

    effect((onCleanup) => {
      const id = this.trackId();
      this.track.set(null);
      if (id === null) {
        return;
      }
      const request = this.catalog.track(id).subscribe({
        next: (track) => this.track.set(track),
        error: () => this.track.set(null), // le titre manque, la vidéo se lit quand même
      });
      onCleanup(() => request.unsubscribe());
    });

    // Hauteur du cadre en variable CSS (--video-height, 0 s'il est caché) : la page et le panneau d'ajout lui
    // laissent la place, car rien ne doit passer devant la vidéo.
    effect((onCleanup) => {
      const element = this.dock().nativeElement;
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() =>
        document.documentElement.style.setProperty('--video-height', `${element.offsetHeight}px`),
      );
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  /** Enregistre le lien collé pour ce morceau, puis joue la nouvelle vidéo. */
  protected save(link: string): void {
    const trackId = this.trackId();
    if (trackId === null || link.trim() === '' || this.saving()) {
      return;
    }
    this.saving.set(true);
    this.linkError.set(null);
    this.videos.set(trackId, link.trim()).subscribe({
      next: (video) => {
        this.saving.set(false);
        if (this.trackId() === trackId) {
          this.editing.set(false);
          this.player.play(trackId, video.video_id);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (this.trackId() === trackId) {
          this.linkError.set(apiErrorMessage(err, "Le lien n'a pas pu être enregistré."));
        }
      },
    });
  }
}
