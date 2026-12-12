import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { PlaylistItem } from '../../../core/api/playlist.service';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { describeTransition } from '../../../shared/key-moves';

/** Côté du dessin, en unités du viewBox ; le centre du disque est au milieu. */
const SIZE = 400;
const CENTER = SIZE / 2;
/** Sillons, étiquette et trou du disque (rayons). */
const GROOVES = [108, 98, 88, 78, 68, 58];
/** Anneau des enchaînements, entre les sillons et les barres. */
const RING_RADIUS = 120;
/** Les barres partent de BAR_START ; la plus lente mesure BAR_MIN, la plus rapide BAR_MAX. */
const BAR_START = 130;
const BAR_MIN = 10;
const BAR_MAX = 66;
/** Écart laissé en haut entre la fin et le début du set (radians). */
const GAP = 0.2;
/** Épaisseur maximale d'une barre, et part de sa place qu'elle remplit. */
const BAR_WIDTH_MAX = 9;
const BAR_FILL = 0.62;
/** Durée totale du dessin des barres, du premier au dernier morceau (ms). */
const DRAW_MS = 900;

/** Barre d'un morceau : segment du rayon `start` au rayon `end`. */
interface Bar {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  delay: number;
  unknown: boolean;
}

/** Arc de l'anneau entre un morceau et le suivant. */
interface Link {
  path: string;
  kind: 'ok' | 'warn' | 'unknown';
}

/** Point du disque à cet angle (0 = en haut, sens des aiguilles d'une montre) et ce rayon. */
function pointAt(angle: number, radius: number): { x: number; y: number } {
  return { x: CENTER + radius * Math.sin(angle), y: CENTER - radius * Math.cos(angle) };
}

/** Le set dessiné sur un vinyle : une barre par morceau (son BPM), un anneau pour les enchaînements. */
@Component({
  selector: 'app-set-disc',
  imports: [DecimalPipe],
  templateUrl: './set-disc.component.html',
  styleUrl: './set-disc.component.scss',
})
export class SetDiscComponent {
  private readonly player = inject(AudioPlayerService);

  readonly items = input.required<PlaylistItem[]>();

  protected readonly size = SIZE;
  protected readonly center = CENTER;
  protected readonly grooves = GROOVES;

  /** Morceau montré (survol ou clavier), ou null. */
  protected readonly active = signal<number | null>(null);

  /** Place prise par un morceau autour du disque (radians). */
  private readonly step = computed(() => (2 * Math.PI - GAP) / Math.max(1, this.items().length));

  protected readonly barWidth = computed(() =>
    Math.min(BAR_WIDTH_MAX, this.step() * BAR_START * BAR_FILL),
  );

  /** Barres des morceaux : longueur selon le BPM, entre le plus lent et le plus rapide du set. */
  protected readonly bars = computed<Bar[]>(() => {
    const items = this.items();
    const known = items.flatMap((i) => (i.track.bpm === null ? [] : [i.track.bpm]));
    const min = Math.min(...known);
    const range = Math.max(...known) - min;
    return items.map((item, i) => {
      const bpm = item.track.bpm;
      const share = bpm === null ? 0 : range === 0 ? 0.5 : (bpm - min) / range;
      const angle = this.angleOf(i);
      const from = pointAt(angle, BAR_START);
      const to = pointAt(angle, BAR_START + BAR_MIN + share * (BAR_MAX - BAR_MIN));
      return {
        x1: from.x,
        y1: from.y,
        x2: to.x,
        y2: to.y,
        delay: (i / items.length) * DRAW_MS,
        unknown: bpm === null,
      };
    });
  });

  /** Arcs de l'anneau : un par enchaînement, coloré selon sa qualité. */
  protected readonly links = computed<Link[]>(() =>
    this.items()
      .slice(0, -1)
      .map((item, i) => {
        const a = pointAt(this.angleOf(i), RING_RADIUS);
        const b = pointAt(this.angleOf(i + 1), RING_RADIUS);
        const large = this.step() > Math.PI ? 1 : 0;
        return {
          path: `M${a.x} ${a.y} A${RING_RADIUS} ${RING_RADIUS} 0 ${large} 1 ${b.x} ${b.y}`,
          kind: describeTransition(item.transition_to_next).kind,
        };
      }),
  );

  /** Place du morceau en écoute dans ce set, ou null. */
  protected readonly playingIndex = computed(() => {
    const current = this.player.current();
    if (current?.kind !== 'track' || this.player.state() !== 'playing') {
      return null;
    }
    const index = this.items().findIndex((i) => i.track.id === current.trackId);
    return index === -1 ? null : index;
  });

  /** Morceau décrit sous le disque : celui qu'on montre, sinon celui qui joue. */
  protected readonly shown = computed(() => {
    const index = this.active() ?? this.playingIndex();
    const item = index === null ? undefined : this.items()[index];
    if (index === null || item === undefined) {
      return null;
    }
    const isLast = index === this.items().length - 1;
    const next = isLast ? null : describeTransition(item.transition_to_next);
    const error = this.player.error();
    return {
      place: index + 1,
      track: item.track,
      warning: next?.kind === 'warn' ? next.text : null,
      error:
        item.track.analysis_status === 'no_preview'
          ? "Pas d'extrait Deezer pour ce morceau"
          : error?.trackId === item.track.id
            ? error.message
            : null,
    };
  });

  /** Description du dessin pour un lecteur d'écran. */
  protected readonly summary = computed(() => {
    const warn = this.links().filter((l) => l.kind === 'warn').length;
    return (
      `Le set sur un vinyle : ${this.items().length} morceaux, ${warn} enchaînements refusés. ` +
      'Flèches pour parcourir les morceaux, Entrée pour écouter.'
    );
  });

  /** Montre le morceau sous le pointeur. */
  protected onPointerMove(event: PointerEvent): void {
    this.active.set(this.indexAt(event));
  }

  /** Écoute (ou met en pause) le morceau cliqué. */
  protected onClick(event: MouseEvent): void {
    const index = this.indexAt(event);
    if (index !== null) {
      this.active.set(index);
      this.listen(index);
    }
  }

  /** Clavier : flèches pour parcourir le set, Entrée ou Espace pour écouter. */
  protected onKeydown(event: KeyboardEvent): void {
    const last = this.items().length - 1;
    const index = this.active();
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      this.active.set(index === null ? 0 : Math.min(last, index + 1));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      this.active.set(index === null ? last : Math.max(0, index - 1));
    } else if ((event.key === 'Enter' || event.key === ' ') && index !== null) {
      this.listen(index);
    } else {
      return;
    }
    event.preventDefault();
  }

  /** Lance ou met en pause l'extrait du morceau à cette place. */
  private listen(index: number): void {
    const track = this.items()[index].track;
    if (track.analysis_status !== 'no_preview') {
      this.player.toggle(track.id);
    }
  }

  /** Angle du milieu de la barre d'un morceau. */
  private angleOf(index: number): number {
    return GAP / 2 + (index + 0.5) * this.step();
  }

  /** Place du morceau sous le pointeur, ou null (centre du disque, coins, espace entre fin et début). */
  private indexAt(event: MouseEvent): number | null {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * SIZE - CENTER;
    const y = ((event.clientY - box.top) / box.height) * SIZE - CENTER;
    const radius = Math.hypot(x, y);
    if (radius < GROOVES[0] || radius > CENTER) {
      return null;
    }
    const angle = (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);
    const index = Math.floor((angle - GAP / 2) / this.step());
    return index >= 0 && index < this.items().length ? index : null;
  }
}
