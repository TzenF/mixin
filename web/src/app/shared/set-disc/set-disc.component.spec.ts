import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlaylistItem, Transition } from '../../core/api/playlist.service';
import { AudioPlayerService } from '../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../core/audio-player.service.fake';
import { SetDiscComponent } from './set-disc.component';

/** Saut de tempo : une rayure sur le disque. */
const REFUSED: Transition = {
  key_move: 'same',
  key_distance: 0,
  half_double: false,
  bpm_diff: 20,
  bpm_change: 16,
  tempo_ok: false,
  same_mode: true,
  compatible: false,
};

/** Morceau de test au BPM donné (null : non analysé). */
function item(id: number, bpm: number | null, next: Transition | null = null): PlaylistItem {
  return {
    item_id: id,
    position: id,
    track: {
      id: `t${id}`,
      title: `Morceau ${id}`,
      artists: ['FISHER'],
      bpm,
      camelot: bpm === null ? null : '6A',
      bpm_source: null,
      key_source: null,
      key_confidence: null,
      analysis_status: bpm === null ? 'no_preview' : 'done',
      favorite: false,
      mine: true,
      duration_ms: 180_000,
    },
    transition_to_next: next,
    my_rating: null,
  };
}

describe('SetDiscComponent', () => {
  let player: FakeAudioPlayerService;

  /** Affiche le disque de ces morceaux, celui de la place `place` sous le bras. */
  function render(items: PlaylistItem[], place = 0): ComponentFixture<SetDiscComponent> {
    player = new FakeAudioPlayerService();
    TestBed.configureTestingModule({
      imports: [SetDiscComponent],
      providers: [{ provide: AudioPlayerService, useValue: player }],
    });
    const fixture = TestBed.createComponent(SetDiscComponent);
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('place', place);
    fixture.detectChanges();
    return fixture;
  }

  /** Élément portant ce data-testid. */
  function el(fixture: ComponentFixture<SetDiscComponent>, id: string): Element {
    return (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`)!;
  }

  /** Nombre de traits d'un tracé SVG. */
  function strokes(element: Element): number {
    return (element.getAttribute('d') ?? '').split('M').length - 1;
  }

  /** Rotation du disque (degrés). */
  function turn(fixture: ComponentFixture<SetDiscComponent>): number {
    const svg = (fixture.nativeElement as HTMLElement).querySelector<SVGElement>('.turning')!;
    return parseFloat(svg.style.getPropertyValue('--turn'));
  }

  /** Appuie sur une touche, le focus étant sur le disque. */
  function press(fixture: ComponentFixture<SetDiscComponent>, key: string): void {
    el(fixture, 'set-disc').dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
  }

  it('dessine une barre par morceau et une rayure par saut de tempo', () => {
    const fixture = render([item(1, 100, REFUSED), item(2, 120), item(3, null)]);
    expect(strokes(el(fixture, 'bars'))).toBe(2);
    expect(strokes(el(fixture, 'active-bar'))).toBe(1);
    expect(strokes(el(fixture, 'scratches'))).toBe(1);
    expect(el(fixture, 'engraving').textContent).toContain('MORCEAU 1');
    expect(el(fixture, 'set-disc').getAttribute('aria-label')).toContain('1 saut de tempo');
  });

  it('clavier : amène les morceaux sous le bras, sans sortir du set, et lance l’écoute', () => {
    const fixture = render([item(1, 100), item(2, 120)]);
    press(fixture, 'ArrowRight');
    press(fixture, 'ArrowRight'); // déjà au dernier
    expect(fixture.componentInstance.place()).toBe(1);
    expect(el(fixture, 'set-disc').getAttribute('aria-valuetext')).toBe('2. Morceau 2');

    press(fixture, 'Enter');
    expect(player.calls).toEqual(['toggle:t2']);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('.playing')).not.toBeNull();
    press(fixture, 'Home');
    expect(fixture.componentInstance.place()).toBe(0);
  });

  it('tourne par le chemin le plus court', () => {
    const items = Array.from({ length: 10 }, (_, i) => item(i, 120));
    const fixture = render(items, 0);
    const before = turn(fixture);
    fixture.componentRef.setInput('place', 9);
    fixture.detectChanges();
    expect(Math.abs(turn(fixture) - before)).toBeLessThan(90);
  });

  it('un clic amène le morceau sous le bras ; rien au centre du disque', () => {
    const fixture = render([item(1, 100), item(2, 120)]);
    const disc = el(fixture, 'set-disc');
    vi.spyOn(disc, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    disc.dispatchEvent(new MouseEvent('click', { clientX: 50, clientY: 55 }));
    expect(fixture.componentInstance.place()).toBe(0);
    const picked: number[] = [];
    fixture.componentInstance.picked.subscribe((place) => picked.push(place));
    disc.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 50 })); // en face du bras
    expect(fixture.componentInstance.place()).toBe(1);
    expect(picked).toEqual([1]); // la page d'un set y fait défiler sa liste
  });

  it('écoute aussi un morceau sans extrait à analyser, et accepte un set vide', () => {
    const fixture = render([item(1, null)]);
    press(fixture, 'Enter');
    expect(player.calls).toEqual(['toggle:t1']);
    fixture.componentRef.setInput('items', []);
    fixture.detectChanges();
    expect(strokes(el(fixture, 'bars'))).toBe(0);
  });
});
