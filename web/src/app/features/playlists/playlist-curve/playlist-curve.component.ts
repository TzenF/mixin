import { DecimalPipe } from '@angular/common';
import {
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { PlaylistItem } from '../../../core/api/playlist.service';
import { TransitionView, describeTransition } from '../../../shared/key-moves';

/** Hauteur du graphique et marges (px) : place des valeurs d'axe à gauche et des numéros en bas. */
const HEIGHT = 220;
const MARGIN = { top: 20, right: 16, bottom: 28, left: 44 };
/** Rayon des points (8 px de diamètre) ; au-delà de MAX_POINTS morceaux, la ligne suffit. */
const MARKER_RADIUS = 4;
const MAX_POINTS = 100;
/** Au plus ce nombre de numéros sous l'axe (les autres morceaux restent lisibles au survol). */
const MAX_X_LABELS = 12;
/** Largeur tant que le conteneur n'est pas mesuré (et dans les tests, sans ResizeObserver). */
const DEFAULT_WIDTH = 720;
/** Distance (px) jusqu'à laquelle un appui saisit un point pour le déplacer. */
const GRAB_RADIUS = 16;
/** Écarts (px) entre un point et l'étiquette de son BPM : au-dessus, au-dessous, à côté. */
const LABEL_ABOVE = 12;
const LABEL_BELOW = 20;
const LABEL_SIDE = 8;
const LABEL_BASELINE = 4;
/** Compteur des identifiants du texte d'aide (une page peut afficher plusieurs courbes). */
let nextHelpId = 0;

/** Déplacement d'un morceau : de sa place d'origine vers sa nouvelle place (index à partir de 0). */
export interface CurveMove {
  from: number;
  to: number;
}

/** Un morceau placé sur la courbe (null : pas de BPM, la courbe s'interrompt). */
interface CurvePoint {
  /** Place affichée (l'aperçu d'un déplacement compris). */
  index: number;
  /** Place dans la playlist enregistrée. */
  source: number;
  item: PlaylistItem;
  x: number;
  y: number | null;
}

/** Un segment entre deux morceaux analysés consécutifs, coloré par la qualité de l'enchaînement. */
interface CurveSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: TransitionView['kind'];
  /** Enchaînement créé par l'aperçu d'un déplacement : sa qualité n'est connue qu'après l'enregistrement. */
  preview: boolean;
}

/**
 * Courbe du BPM morceau par morceau d'une playlist ; chaque segment porte la qualité de l'enchaînement.
 * Modifiable (`editable`) : on glisse un point vers une autre place, la sortie `moved` dit lequel et où.
 */
@Component({
  selector: 'app-playlist-curve',
  imports: [DecimalPipe],
  templateUrl: './playlist-curve.component.html',
  styleUrl: './playlist-curve.component.scss',
})
export class PlaylistCurveComponent {
  readonly items = input.required<PlaylistItem[]>();
  /** Vrai si les points peuvent être glissés pour réordonner (playlist à moi). */
  readonly editable = input(false);
  /** Un morceau a été déplacé (à la souris, au doigt ou au clavier). */
  readonly moved = output<CurveMove>();

  protected readonly height = HEIGHT;
  protected readonly margin = MARGIN;
  protected readonly markerRadius = MARKER_RADIUS;
  /** Identifiant du texte d'aide au déplacement, lu par les lecteurs d'écran. */
  protected readonly helpId = `curve-help-${nextHelpId++}`;
  /** Largeur réelle du conteneur (px) : le texte garde sa taille, même sur téléphone. */
  protected readonly width = signal(DEFAULT_WIDTH);
  /** Morceau survolé ou choisi au clavier, ou null. */
  protected readonly active = signal<number | null>(null);
  /** Déplacement en cours (aperçu), ou null. */
  protected readonly drag = signal<CurveMove | null>(null);
  /** Point saisi au pointeur, pas encore déplacé d'une demi-place (un simple clic ne déplace rien). */
  private pressed: { index: number; startX: number } | null = null;

  /** Zone du graphique, mesurée pour que le SVG ait la largeur réelle (pas de texte rétréci). */
  private readonly plot = viewChild<ElementRef<HTMLElement>>('plot');

  constructor() {
    effect((onCleanup) => {
      const element = this.plot()?.nativeElement;
      if (element === undefined || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(([entry]) => {
        if (entry.contentRect.width > 0) {
          this.width.set(entry.contentRect.width);
        }
      });
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });
  }

  /** BPM des morceaux analysés. */
  private readonly bpms = computed(() =>
    this.items().flatMap((item) => (item.track.bpm === null ? [] : [item.track.bpm])),
  );

  /** Vrai s'il y a de quoi tracer une courbe (au moins deux morceaux analysés). */
  protected readonly drawable = computed(() => this.bpms().length >= 2);

  /** Bornes de l'axe des BPM, arrondies à 5 (au moins 10 BPM d'écart). */
  protected readonly yDomain = computed(() => {
    const bpms = this.bpms();
    let low = Math.floor(Math.min(...bpms) / 5) * 5;
    let high = Math.ceil(Math.max(...bpms) / 5) * 5;
    if (high - low < 10) {
      low -= 5;
      high += 5;
    }
    return { low, high };
  });

  /** Valeurs de l'axe des BPM : un pas de 5, 10 ou 20 pour garder 3 à 6 graduations. */
  protected readonly yTicks = computed(() => {
    const { low, high } = this.yDomain();
    const step = [5, 10, 20, 40].find((s) => (high - low) / s <= 6) ?? 40;
    const ticks: number[] = [];
    for (let v = Math.ceil(low / step) * step; v <= high; v += step) {
      ticks.push(v);
    }
    return ticks.map((value) => ({ value, y: this.yOf(value) }));
  });

  /** Écart horizontal (px) entre deux places. */
  private readonly step = computed(() => {
    const count = this.items().length;
    const plotWidth = this.width() - MARGIN.left - MARGIN.right;
    return count > 1 ? plotWidth / (count - 1) : 0;
  });

  /** Places d'origine dans l'ordre affiché : l'ordre enregistré, ou l'aperçu du déplacement en cours. */
  private readonly order = computed(() => {
    const order = this.items().map((_, index) => index);
    const drag = this.drag();
    if (drag !== null) {
      const [moved] = order.splice(drag.from, 1);
      order.splice(drag.to, 0, moved);
    }
    return order;
  });

  /** Chaque morceau à sa place, avec sa hauteur (null sans BPM). */
  protected readonly points = computed((): CurvePoint[] => {
    const items = this.items();
    return this.order().map((source, index) => {
      const item = items[source];
      return {
        index,
        source,
        item,
        x: MARGIN.left + index * this.step(),
        y: item.track.bpm === null ? null : this.yOf(item.track.bpm),
      };
    });
  });

  /** Vrai si les points peuvent être glissés (au-delà de MAX_POINTS morceaux, ils ne sont plus dessinés). */
  protected readonly canDrag = computed(() => this.editable() && this.markers().length > 0);

  /** Points dessinés (au-delà de MAX_POINTS morceaux, la ligne seule reste lisible). */
  protected readonly markers = computed(() =>
    this.points().length > MAX_POINTS ? [] : this.points().filter((p) => p.y !== null),
  );

  /** Segments entre morceaux analysés consécutifs ; un morceau non analysé interrompt la courbe. */
  protected readonly segments = computed((): CurveSegment[] => {
    const points = this.points();
    const segments: CurveSegment[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      if (a.y !== null && b.y !== null) {
        // La qualité n'est connue que pour une paire déjà voisine : la règle n'est écrite qu'en SQL.
        const preview = b.source !== a.source + 1;
        const kind = preview ? 'unknown' : describeTransition(a.item.transition_to_next).kind;
        segments.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y, kind, preview });
      }
    }
    return segments;
  });

  /** Repères ⚠ au milieu des enchaînements refusés (la couleur n'est jamais le seul signal). */
  protected readonly warnings = computed(() =>
    this.segments()
      .filter((s) => s.kind === 'warn')
      .map((s) => ({ x: (s.x1 + s.x2) / 2, y: (s.y1 + s.y2) / 2 })),
  );

  /** Numéros sous l'axe : 1, puis un sur k pour en garder au plus MAX_X_LABELS, et le dernier. */
  protected readonly xLabels = computed(() => {
    const points = this.points();
    const every = Math.ceil(points.length / MAX_X_LABELS);
    return points.filter((p) => p.index % every === 0 || p.index === points.length - 1);
  });

  /** Étiquettes directes : seulement le BPM le plus bas et le plus haut. */
  protected readonly extremes = computed(() => {
    const analysed = this.points().filter((p) => p.y !== null);
    if (analysed.length < 2) {
      return [];
    }
    const bpm = (p: CurvePoint): number => p.item.track.bpm ?? 0;
    const lowest = analysed.reduce((a, b) => (bpm(b) < bpm(a) ? b : a));
    const highest = analysed.reduce((a, b) => (bpm(b) > bpm(a) ? b : a));
    return bpm(lowest) === bpm(highest)
      ? [this.labelOf(highest, true)]
      : [this.labelOf(lowest, false), this.labelOf(highest, true)];
  });

  /** Morceau survolé, avec le texte de l'enchaînement vers le suivant. */
  protected readonly tooltip = computed(() => {
    const index = this.active();
    const point = index === null ? undefined : this.points()[index];
    if (point === undefined) {
      return null;
    }
    const isLast = point.index === this.points().length - 1;
    const moving = this.drag() !== null;
    return {
      point,
      moving,
      next: isLast || moving ? null : describeTransition(point.item.transition_to_next).text,
      /** L'infobulle passe à gauche de la ligne dans la moitié droite du graphique. */
      flip: point.x > this.width() / 2,
    };
  });

  /** Résumé lu par les lecteurs d'écran (la liste en dessous donne chaque valeur). */
  protected readonly summary = computed(() => {
    const bpms = this.bpms();
    const warn = this.segments().filter((s) => s.kind === 'warn').length;
    return (
      `Courbe des BPM de ${Math.min(...bpms).toFixed(0)} à ${Math.max(...bpms).toFixed(0)}, ` +
      `${warn} enchaînement${warn > 1 ? 's' : ''} à vérifier.`
    );
  });

  /** Saisit le point sous le pointeur, si la playlist est modifiable. */
  protected onPointerDown(event: PointerEvent): void {
    if (!this.canDrag()) {
      return;
    }
    const svg = event.currentTarget as SVGElement;
    const { x, y } = this.pointerPosition(event, svg);
    const point = this.nearest(x);
    if (point?.y == null || Math.hypot(point.x - x, point.y - y) > GRAB_RADIUS) {
      return;
    }
    event.preventDefault();
    svg.setPointerCapture?.(event.pointerId);
    this.pressed = { index: point.index, startX: x };
    this.active.set(point.index);
  }

  /** Suit le pointeur : le morceau le plus proche devient actif, ou reçoit le point déplacé. */
  protected onPointerMove(event: PointerEvent): void {
    const { x } = this.pointerPosition(event, event.currentTarget as SVGElement);
    const pressed = this.pressed;
    if (pressed !== null && this.drag() === null) {
      if (Math.abs(x - pressed.startX) < this.step() / 2) {
        return;
      }
      this.drag.set({ from: pressed.index, to: pressed.index });
    }
    const nearest = this.nearest(x);
    if (nearest === undefined) {
      return;
    }
    const drag = this.drag();
    if (drag !== null) {
      this.drag.set({ ...drag, to: nearest.index });
    }
    this.active.set(nearest.index);
  }

  /** Pose le point déplacé : émet le déplacement s'il a changé de place. */
  protected onPointerUp(): void {
    this.pressed = null;
    this.drop();
  }

  /** Abandonne le déplacement (geste interrompu par le navigateur). */
  protected onPointerCancel(): void {
    this.pressed = null;
    this.cancelDrag();
  }

  /** Le pointeur quitte le graphique : plus de morceau actif, sauf pendant un déplacement. */
  protected onPointerLeave(): void {
    if (this.drag() === null && this.pressed === null) {
      this.active.set(null);
    }
  }

  /**
   * Flèches gauche / droite : morceau précédent / suivant ; Début / Fin : premier / dernier.
   * Modifiable : Espace ou Entrée prend le morceau, les flèches le déplacent, Espace ou Entrée le pose, Échap annule.
   */
  protected onKeydown(event: KeyboardEvent): void {
    const drag = this.drag();
    if (event.key === ' ' || event.key === 'Enter') {
      const current = this.active();
      if (drag !== null) {
        this.drop();
      } else if (this.canDrag() && current !== null) {
        this.drag.set({ from: current, to: current });
      } else {
        return;
      }
      event.preventDefault();
      return;
    }
    if (event.key === 'Escape' && drag !== null) {
      event.preventDefault();
      this.cancelDrag();
      return;
    }
    const last = this.points().length - 1;
    const current = drag?.to ?? this.active() ?? 0;
    const next =
      event.key === 'ArrowRight'
        ? Math.min(current + 1, last)
        : event.key === 'ArrowLeft'
          ? Math.max(current - 1, 0)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next !== null) {
      event.preventDefault();
      if (drag !== null) {
        this.drag.set({ ...drag, to: next });
      }
      this.active.set(next);
    }
  }

  /** Perte du focus : le déplacement au clavier est abandonné. */
  protected onBlur(): void {
    this.cancelDrag();
    this.active.set(null);
  }

  /** Au focus clavier, le premier morceau est montré. */
  protected onFocus(): void {
    if (this.active() === null) {
      this.active.set(0);
    }
  }

  /** Termine le déplacement en cours et l'émet s'il a changé de place. */
  private drop(): void {
    const drag = this.drag();
    this.drag.set(null);
    if (drag !== null && drag.to !== drag.from) {
      this.moved.emit(drag);
    }
  }

  /** Annule le déplacement en cours : le morceau revient à sa place. */
  private cancelDrag(): void {
    const drag = this.drag();
    if (drag !== null) {
      this.drag.set(null);
      this.active.set(drag.from);
    }
  }

  /** Position du pointeur dans le graphique (px). */
  private pointerPosition(event: PointerEvent, svg: SVGElement): { x: number; y: number } {
    const box = svg.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  /** Point le plus proche horizontalement de x, ou undefined sans morceau. */
  private nearest(x: number): CurvePoint | undefined {
    const points = this.points();
    return points.length === 0
      ? undefined
      : points.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  }

  /**
   * Place de l'étiquette d'un extrême : au-dessus ou au-dessous du point ; à côté quand le dessous
   * déborderait du tracé (elle chevaucherait les numéros de l'axe).
   */
  private labelOf(point: CurvePoint, above: boolean) {
    const y = point.y ?? 0;
    if (above || y + LABEL_BELOW <= HEIGHT - MARGIN.bottom) {
      return { point, x: point.x, y: y + (above ? -LABEL_ABOVE : LABEL_BELOW), anchor: 'middle' };
    }
    const right = point.x + LABEL_SIDE * 6 < this.width() - MARGIN.right;
    return {
      point,
      x: point.x + (right ? LABEL_SIDE : -LABEL_SIDE),
      y: y + LABEL_BASELINE,
      anchor: right ? 'start' : 'end',
    };
  }

  /** Hauteur (px) d'un BPM sur l'axe. */
  private yOf(bpm: number): number {
    const { low, high } = this.yDomain();
    const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
    return MARGIN.top + ((high - bpm) / (high - low)) * plotHeight;
  }
}
