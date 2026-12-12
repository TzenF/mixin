import { DecimalPipe } from '@angular/common';
import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { AudioPlayerService } from '../../core/audio-player.service';
import { EqualizerComponent } from '../../shared/equalizer/equalizer.component';
import { HeroComponent } from '../../shared/hero/hero.component';
import { hueOf, keyTextColor } from '../../shared/iris';
import { KeyLabelComponent } from '../../shared/key-label/key-label.component';
import { describeTransition, tempoJumps } from '../../shared/key-moves';
import { PlayButtonComponent } from '../../shared/play-button/play-button.component';
import { SetDiscComponent } from '../../shared/set-disc/set-disc.component';
import { titleSize } from '../../shared/set-title';
import { TransitionRowComponent } from '../playlists/transition-row/transition-row.component';
import { DEMO_ITEMS, DEMO_VIDEOS } from './demo-set';
import { YoutubePlayerService } from './youtube-player.service';

const NAME = 'Set d’essai';

/** Page d'essai (hors menu) : un set fictif dont le son vient du lecteur YouTube, avec les animations de Mixin. */
@Component({
  selector: 'app-youtube-trial-page',
  imports: [
    DecimalPipe,
    EqualizerComponent,
    HeroComponent,
    KeyLabelComponent,
    PlayButtonComponent,
    SetDiscComponent,
    TransitionRowComponent,
  ],
  // Les composants de la page demandent AudioPlayerService : ils reçoivent YouTube à la place des extraits Deezer.
  providers: [
    YoutubePlayerService,
    { provide: AudioPlayerService, useExisting: YoutubePlayerService },
  ],
  templateUrl: './youtube-trial.page.html',
  styleUrl: './youtube-trial.page.scss',
})
export class YoutubeTrialPage {
  protected readonly player = inject(YoutubePlayerService);
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');

  protected readonly name = NAME;
  protected readonly titleSize = titleSize(NAME);
  protected readonly items = DEMO_ITEMS;
  protected readonly keys = DEMO_ITEMS.map((i) => i.track.camelot);
  protected readonly keyTextColor = keyTextColor;
  protected readonly rows = DEMO_ITEMS.map((item, i) => ({
    track: item.track,
    next: DEMO_ITEMS.at(i + 1)?.track.id ?? null,
    transition: describeTransition(item.transition_to_next),
  }));
  protected readonly jumps = tempoJumps(
    this.rows.filter((r) => r.next !== null && r.transition.kind === 'warn').length,
  );

  /** Vrai pendant que la vidéo joue. */
  protected readonly playing = computed(() => this.player.state() === 'playing');

  /** Morceau choisi (chargé, joué ou en pause), ou null : la vidéo est alors cachée. */
  protected readonly chosen = computed(
    () => DEMO_ITEMS.find((i) => i.track.id === this.player.current())?.track ?? null,
  );

  /** Place du morceau sous le bras du disque : celui qui joue, ou le dernier choisi. */
  protected readonly place = linkedSignal<number, number>({
    source: () => DEMO_ITEMS.findIndex((i) => i.track.id === this.player.current()),
    computation: (playing, previous) => (playing >= 0 ? playing : (previous?.value ?? 0)),
  });

  /** Teinte du morceau sous le bras : elle éclaire la page. */
  protected readonly litHue = computed(() => hueOf(this.keys.at(this.place())));

  constructor() {
    afterNextRender(() => this.player.attach(this.frame().nativeElement, DEMO_VIDEOS));
  }

  /** Joue le morceau cliqué sur le disque, sauf s'il est déjà en cours. */
  protected play(place: number): void {
    const id = DEMO_ITEMS[place].track.id;
    if (this.player.current() !== id) {
      this.player.toggle(id);
    }
  }
}
