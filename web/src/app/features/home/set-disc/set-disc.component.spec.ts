import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlaylistItem, Transition } from '../../../core/api/playlist.service';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../../core/audio-player.service.fake';
import { SetDiscComponent } from './set-disc.component';

/** Enchaînement refusé : tempo trop éloigné. */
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

  /** Affiche le vinyle de ces morceaux. */
  function render(items: PlaylistItem[]): ComponentFixture<SetDiscComponent> {
    player = new FakeAudioPlayerService();
    TestBed.configureTestingModule({
      imports: [SetDiscComponent],
      providers: [{ provide: AudioPlayerService, useValue: player }],
    });
    const fixture = TestBed.createComponent(SetDiscComponent);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();
    return fixture;
  }

  /** Éléments portant ce data-testid. */
  function all(fixture: ComponentFixture<SetDiscComponent>, id: string): Element[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`),
    );
  }

  /** Appuie sur une touche, le focus étant sur le vinyle. */
  function press(fixture: ComponentFixture<SetDiscComponent>, key: string): void {
    all(fixture, 'set-disc')[0].dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
  }

  /** Longueur d'une barre. */
  function length(bar: Element): number {
    const n = (name: string): number => Number(bar.getAttribute(name));
    return Math.hypot(n('x2') - n('x1'), n('y2') - n('y1'));
  }

  it('dessine une barre par morceau, plus longue quand le BPM est plus élevé', () => {
    const fixture = render([item(1, 100, REFUSED), item(2, 120), item(3, null)]);
    const bars = all(fixture, 'disc-bar');
    expect(bars.length).toBe(3);
    expect(length(bars[1])).toBeGreaterThan(length(bars[0]));
    expect(bars[2].classList).toContain('unknown');
    const links = all(fixture, 'disc-link').map((l) => l.getAttribute('class'));
    expect(links).toEqual(['link warn', 'link unknown']);
  });

  it('clavier : parcourt les morceaux et lance l’écoute', () => {
    const fixture = render([item(1, 100, REFUSED), item(2, 120)]);
    press(fixture, 'ArrowRight');
    const readout = all(fixture, 'disc-readout')[0];
    expect(readout.textContent).toContain('1. Morceau 1');
    expect(readout.textContent).toContain('tempo +16,0 %');
    press(fixture, 'ArrowRight');
    expect(readout.textContent).toContain('2. Morceau 2');
    press(fixture, 'Enter');
    expect(player.calls).toEqual(['toggle:t2']);
    expect(all(fixture, 'disc-bar')[1].classList).toContain('playing');
  });

  it('ne lance rien pour un morceau sans extrait', () => {
    const fixture = render([item(1, null)]);
    press(fixture, 'ArrowRight');
    press(fixture, 'Enter');
    expect(player.calls).toEqual([]);
    expect(all(fixture, 'disc-readout')[0].textContent).toContain("Pas d'extrait");
  });
});
