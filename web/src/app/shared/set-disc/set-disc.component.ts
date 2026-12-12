import { Component, computed, inject, input, linkedSignal, model, output } from '@angular/core';
import { PlaylistItem } from '../../core/api/playlist.service';
import { AudioPlayerService } from '../../core/audio-player.service';
import { IrisDiscComponent } from '../iris-disc/iris-disc.component';
import { DISC_GAP, placeAngle } from '../iris';
import { describeTransition, tempoJumps } from '../key-moves';

/** Côté du dessin, en unités du viewBox ; le centre du disque est au milieu. */
const SIZE = 1000;
const CENTER = SIZE / 2;
/** Les barres partent du bord du disque ; la plus lente mesure BAR_MIN, la plus rapide BAR_MAX. */
const BAR_START = 400;
const BAR_MIN = 12;
const BAR_MAX = 92;
/** Barre d'un morceau sans BPM : un simple point. */
const BAR_UNKNOWN = 4;
/** Épaisseur maximale d'une barre, et part de sa place qu'elle remplit. */
const BAR_WIDTH_MAX = 8;
const BAR_FILL = 0.5;
const ACTIVE_WIDTH_MIN = 5;
/** Rayure d'un saut de tempo : ses rayons, et de combien elle zigzague (part de sa largeur). */
const SCRATCH: readonly [radius: number, shift: number][] = [
  [186, 0],
  [236, 1],
  [292, -0.5],
  [340, 0.7],
  [BAR_START, 0],
];
const SCRATCH_JITTER = 1.1;
/** Au-delà, les rayures couvriraient les couleurs : seulement une marque au bord. */
const MAX_LONG_SCRATCHES = 60;
/** En dessous de ce rayon (étiquette et titre gravé), un clic ne choisit rien. */
const PICK_RADIUS = 180;
/** Longueur du texte gravé autour de l'étiquette, et du titre qu'on y garde (caractères). */
const ENGRAVING_LENGTH = 64;
const ENGRAVED_TITLE = 34;

/** Point du disque à cet angle (degrés, 0 = en haut, sens des aiguilles d'une montre) et ce rayon. */
function pointAt(degrees: number, radius: number): string {
  const a = (degrees * Math.PI) / 180;
  return `${(CENTER + radius * Math.sin(a)).toFixed(1)} ${(CENTER - radius * Math.cos(a)).toFixed(1)}`;
}

/** Grand disque d'un set : couleurs des tonalités, une barre par morceau (son BPM), une rayure par saut de tempo. */
@Component({
  selector: 'app-set-disc',
  imports: [IrisDiscComponent],
  templateUrl: './set-disc.component.html',
  styleUrl: './set-disc.component.scss',
})
export class SetDiscComponent {
  private readonly player = inject(AudioPlayerService);

  readonly items = input.required<PlaylistItem[]>();
  /** Place du morceau sous le bras de lecture (0 = le premier) : le disque tourne pour l'y amener. */
  readonly place = model.required<number>();

  /** Place du morceau cliqué sur le disque. */
  readonly picked = output<number>();

  protected readonly viewBox = `0 0 ${SIZE} ${SIZE}`;
  protected readonly keys = computed(() => this.items().map((i) => i.track.camelot));
  /** Morceau sous le bras, ou null si le set est vide. */
  protected readonly current = computed(() => this.items().at(this.place())?.track ?? null);

  /** Rotation du disque, par le chemin le plus court depuis la précédente (jamais un tour pour rien). */
  protected readonly turn = linkedSignal<number, number>({
    source: () => -placeAngle(this.place(), this.items().length),
    computation: (target, previous) =>
      previous === undefined
        ? target
        : previous.value + ((((target - previous.value) % 360) + 540) % 360) - 180,
  });

  /** Place prise par un morceau autour du disque (degrés). */
  private readonly step = computed(() => (360 - DISC_GAP) / Math.max(1, this.items().length));

  protected readonly barWidth = computed(() =>
    Math.min(BAR_WIDTH_MAX, ((this.step() * Math.PI) / 180) * BAR_START * BAR_FILL),
  );
  protected readonly activeWidth = computed(() => Math.max(ACTIVE_WIDTH_MIN, this.barWidth()));

  /** Tracé de chaque barre : longueur selon le BPM, entre le plus lent et le plus rapide du set. */
  private readonly bars = computed(() => {
    const items = this.items();
    const known = items.flatMap((i) => (i.track.bpm === null ? [] : [i.track.bpm]));
    const min = Math.min(...known);
    const range = Math.max(...known) - min;
    return items.map(({ track: { bpm } }, i) => {
      const share = bpm === null || range === 0 ? 0.5 : (bpm - min) / range;
      const length = bpm === null ? BAR_UNKNOWN : BAR_MIN + share * (BAR_MAX - BAR_MIN);
      const angle = placeAngle(i, items.length);
      return `M${pointAt(angle, BAR_START)}L${pointAt(angle, BAR_START + length)}`;
    });
  });
  protected readonly otherBars = computed(() =>
    this.bars()
      .filter((_, i) => i !== this.place())
      .join(''),
  );
  protected readonly activeBar = computed(() => this.bars().at(this.place()) ?? '');

  /** Nombre de sauts de tempo, et leurs rayures (entre un morceau et le suivant). */
  protected readonly scratches = computed(() => {
    const items = this.items();
    const jumps = items
      .slice(0, -1)
      .flatMap((item, i) =>
        describeTransition(item.transition_to_next).kind === 'warn' ? [i] : [],
      );
    const long = jumps.length <= MAX_LONG_SCRATCHES;
    const jitter = Math.min(SCRATCH_JITTER, this.step() / 4);
    const points = long ? SCRATCH : SCRATCH.slice(-2);
    const path = jumps
      .map((i) => {
        const angle = placeAngle(i, items.length) + this.step() / 2;
        return (
          'M' +
          points.map(([r, shift]) => pointAt(angle + (long ? shift * jitter : 0), r)).join('L')
        );
      })
      .join('');
    return { count: jumps.length, long, path };
  });

  /** Titre, artiste et BPM gravés autour de l'étiquette, répétés pour en faire le tour. */
  protected readonly engraving = computed(() => {
    const track = this.current();
    if (track === null) {
      return '';
    }
    const title =
      track.title.length > ENGRAVED_TITLE
        ? `${track.title.slice(0, ENGRAVED_TITLE - 1)}…`
        : track.title;
    const bpm = track.bpm === null ? '' : `${track.bpm.toFixed(1).replace('.', ',')} BPM`;
    const once = [title, track.artists.at(0) ?? '', bpm, '', ''].join('\u2003').toUpperCase();
    return once.repeat(Math.max(1, Math.floor(ENGRAVING_LENGTH / once.length)));
  });

  /** Vrai pendant que le morceau sous le bras joue : le titre gravé tourne. */
  protected readonly playing = computed(() => {
    const current = this.player.current();
    return (
      current?.kind === 'track' &&
      current.trackId === this.current()?.id &&
      this.player.state() === 'playing'
    );
  });

  /** Description du dessin pour un lecteur d'écran. */
  protected readonly label = computed(
    () =>
      `Le set sur un disque : ${this.items().length} morceaux, ${tempoJumps(this.scratches().count).toLowerCase()}. ` +
      'Flèches pour passer d’un morceau à l’autre, Entrée pour écouter.',
  );

  /** Morceau sous le bras, dit par un lecteur d'écran. */
  protected readonly valueText = computed(
    () => `${this.place() + 1}. ${this.current()?.title ?? 'aucun morceau'}`,
  );

  /** Amène sous le bras le morceau cliqué. */
  protected onClick(event: MouseEvent): void {
    const box = (event.currentTarget as Element).getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width - 0.5;
    const y = (event.clientY - box.top) / box.height - 0.5;
    if (Math.hypot(x, y) * SIZE < PICK_RADIUS || this.items().length === 0) {
      return;
    }
    // Le bras est à droite, ou en bas sur téléphone (variable CSS `--needle`).
    const needle = parseFloat(
      getComputedStyle(event.currentTarget as Element).getPropertyValue('--needle') || '90',
    );
    const pointer = (Math.atan2(x, -y) * 180) / Math.PI;
    const angle = (((pointer - needle - this.turn()) % 360) + 360) % 360;
    this.goTo(Math.floor((angle - DISC_GAP / 2) / this.step()));
    this.picked.emit(this.place());
  }

  /** Clavier : flèches, Début et Fin pour parcourir le set, Entrée ou Espace pour écouter. */
  protected onKeydown(event: KeyboardEvent): void {
    const last = this.items().length - 1;
    const track = this.current();
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      this.goTo(this.place() + 1);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      this.goTo(this.place() - 1);
    } else if (event.key === 'Home') {
      this.goTo(0);
    } else if (event.key === 'End') {
      this.goTo(last);
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (track !== null && track.analysis_status !== 'no_preview') {
        this.player.toggle(track.id);
      }
    } else {
      return;
    }
    event.preventDefault();
  }

  /** Va à cette place, sans sortir du set. */
  private goTo(place: number): void {
    this.place.set(Math.max(0, Math.min(this.items().length - 1, place)));
  }
}
