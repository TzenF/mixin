import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CatalogTrack } from '../../../core/api/catalog.service';
import { PlaylistItem, Transition } from '../../../core/api/playlist.service';
import { CurveMove, PlaylistCurveComponent } from './playlist-curve.component';

const GOOD: Transition = {
  key_move: 'adjacent',
  key_distance: 1,
  half_double: false,
  bpm_diff: 0.008,
  bpm_change: 0.8,
  tempo_ok: true,
  same_mode: true,
  compatible: true,
};
const FAR_KEY: Transition = { ...GOOD, key_move: null, key_distance: 5, compatible: false };
const TOO_FAST: Transition = { ...GOOD, bpm_change: 8, tempo_ok: false, compatible: false };

/** Élément de playlist de test (bpm null = pas analysé). */
function item(id: number, bpm: number | null, next: Transition | null): PlaylistItem {
  const track: CatalogTrack = {
    id: `t${id}`,
    title: `Titre ${id}`,
    artists: [],
    bpm,
    camelot: bpm === null ? null : '6A',
    bpm_source: null,
    key_source: null,
    key_confidence: null,
    analysis_status: bpm === null ? 'pending' : 'done',
    favorite: false,
    mine: true,
  };
  return { item_id: id, position: id - 1, track, transition_to_next: next, my_rating: null };
}

describe('PlaylistCurveComponent', () => {
  /** Affiche la courbe de ces morceaux. */
  async function render(items: PlaylistItem[]): Promise<ComponentFixture<PlaylistCurveComponent>> {
    TestBed.configureTestingModule({ imports: [PlaylistCurveComponent] });
    const fixture = TestBed.createComponent(PlaylistCurveComponent);
    fixture.componentRef.setInput('items', items);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  /** Raccourci : éléments portant ce data-testid. */
  function all(fixture: ComponentFixture<PlaylistCurveComponent>, id: string): Element[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`),
    );
  }

  it('trace un segment par enchaînement, coloré par sa qualité, avec ⚠ sur les seuls sauts de tempo', async () => {
    const fixture = await render([
      item(1, 124, GOOD),
      item(2, 125, FAR_KEY),
      item(3, 125, TOO_FAST),
      item(4, 135, null),
    ]);

    const segments = all(fixture, 'curve-segment').map((s) => s.getAttribute('class'));
    expect(segments).toEqual(['segment ok', 'segment far', 'segment warn']);
    expect(all(fixture, 'curve-warning').length).toBe(1);
    expect(all(fixture, 'curve-marker').length).toBe(4);
  });

  it('interrompt la courbe sur un morceau non analysé', async () => {
    const fixture = await render([item(1, 124, null), item(2, null, null), item(3, 126, null)]);

    expect(all(fixture, 'curve-segment').length).toBe(0);
    expect(all(fixture, 'curve-marker').length).toBe(2);
  });

  it('étiquette seulement le BPM le plus bas et le plus haut', async () => {
    const fixture = await render([item(1, 124, GOOD), item(2, 125, GOOD), item(3, 128, null)]);

    expect(all(fixture, 'curve-extreme').map((e) => e.textContent?.trim())).toEqual(['124', '128']);
  });

  it("n'écrit pas le BPM le plus bas sur les numéros de l'axe quand il touche le bas du tracé", async () => {
    // 95,9 : l'axe commence à 95, le point est presque sur le bord du bas.
    const fixture = await render([item(1, 95.9, GOOD), item(2, 110, GOOD), item(3, 128, null)]);

    const lowest = all(fixture, 'curve-extreme')[0];
    const plotBottom = 220 - 28;
    expect(Number(lowest.getAttribute('y'))).toBeLessThanOrEqual(plotBottom);
    expect(lowest.getAttribute('text-anchor')).toBe('start');
  });

  it('montre le morceau et son enchaînement au clavier', async () => {
    const fixture = await render([item(1, 124, GOOD), item(2, 125, TOO_FAST), item(3, 135, null)]);
    const svg = all(fixture, 'curve-svg')[0] as SVGElement;

    svg.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(all(fixture, 'curve-tooltip')[0].textContent).toContain('1. Titre 1');
    expect(all(fixture, 'curve-tooltip')[0].textContent).toContain('Tonalité voisine');

    svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    fixture.detectChanges();
    const last = all(fixture, 'curve-tooltip')[0].textContent ?? '';
    expect(last).toContain('135.0 BPM');
    expect(last).not.toContain('→'); // pas d'enchaînement après le dernier
  });

  describe('déplacer un morceau', () => {
    const ITEMS = (): PlaylistItem[] => [
      item(1, 124, GOOD),
      item(2, 125, TOO_FAST),
      item(3, 135, null),
    ];

    /** Affiche une courbe modifiable et note les déplacements émis. */
    async function renderEditable(
      editable = true,
    ): Promise<{ fixture: ComponentFixture<PlaylistCurveComponent>; moves: CurveMove[] }> {
      const fixture = await render(ITEMS());
      fixture.componentRef.setInput('editable', editable);
      fixture.detectChanges();
      const moves: CurveMove[] = [];
      fixture.componentInstance.moved.subscribe((move) => moves.push(move));
      return { fixture, moves };
    }

    /** Envoie un événement pointeur au graphique (jsdom : le SVG commence en 0, 0). */
    function pointer(
      fixture: ComponentFixture<PlaylistCurveComponent>,
      type: string,
      x: number,
      y = 0,
    ): void {
      const svg = all(fixture, 'curve-svg')[0];
      svg.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }));
      fixture.detectChanges();
    }

    /** Centre du point n (0 = premier). */
    function marker(fixture: ComponentFixture<PlaylistCurveComponent>, n: number): number[] {
      const circle = all(fixture, 'curve-marker')[n];
      return [Number(circle.getAttribute('cx')), Number(circle.getAttribute('cy'))];
    }

    /** Classes des segments, dans l'ordre affiché. */
    function segmentClasses(fixture: ComponentFixture<PlaylistCurveComponent>): (string | null)[] {
      return all(fixture, 'curve-segment').map((s) => s.getAttribute('class'));
    }

    it('glisse un point vers une autre place : aperçu, puis déplacement émis', async () => {
      const { fixture, moves } = await renderEditable();
      const [x0, y0] = marker(fixture, 0);
      const [x2] = marker(fixture, 2);

      pointer(fixture, 'pointerdown', x0, y0);
      pointer(fixture, 'pointermove', x2, y0);
      // ordre provisoire 2, 3, 1 : la paire 2 → 3 garde sa qualité, 3 → 1 n'est pas encore connue
      expect(segmentClasses(fixture)).toEqual(['segment warn', 'segment unknown preview']);
      expect(all(fixture, 'curve-warning').length).toBe(1);
      expect(all(fixture, 'curve-tooltip')[0].textContent).toContain('3. Titre 1');
      expect(all(fixture, 'curve-tooltip')[0].textContent).toContain('Déplacer vers la place 3');

      pointer(fixture, 'pointerup', x2, y0);
      expect(moves).toEqual([{ from: 0, to: 2 }]);
      expect(segmentClasses(fixture)).toEqual(['segment ok', 'segment warn']);
    });

    it('ne déplace rien sur un simple clic, un petit geste ou un retour à la même place', async () => {
      const { fixture, moves } = await renderEditable();
      const [x0, y0] = marker(fixture, 0);
      const [x1] = marker(fixture, 1);

      pointer(fixture, 'pointerdown', x0, y0);
      pointer(fixture, 'pointermove', x0 + 20, y0);
      expect(segmentClasses(fixture)).toEqual(['segment ok', 'segment warn']);
      pointer(fixture, 'pointerup', x0 + 20, y0);

      pointer(fixture, 'pointerdown', x0, y0);
      pointer(fixture, 'pointermove', x1, y0);
      pointer(fixture, 'pointermove', x0, y0);
      pointer(fixture, 'pointerup', x0, y0);

      expect(moves).toEqual([]);
    });

    it('ne saisit rien loin d’un point', async () => {
      const { fixture, moves } = await renderEditable();
      const [x0, y0] = marker(fixture, 0);
      const [x2] = marker(fixture, 2);

      pointer(fixture, 'pointerdown', x0, y0 + 60);
      pointer(fixture, 'pointermove', x2, y0 + 60);
      pointer(fixture, 'pointerup', x2, y0 + 60);

      expect(moves).toEqual([]);
    });

    it('ne déplace rien sur une playlist en lecture seule', async () => {
      const { fixture, moves } = await renderEditable(false);
      const [x0, y0] = marker(fixture, 0);
      const [x2] = marker(fixture, 2);

      pointer(fixture, 'pointerdown', x0, y0);
      pointer(fixture, 'pointermove', x2, y0);
      pointer(fixture, 'pointerup', x2, y0);

      expect(moves).toEqual([]);
      expect(all(fixture, 'curve-help').length).toBe(0);
    });

    it('se déplace au clavier : Espace prend, les flèches déplacent, Entrée pose, Échap annule', async () => {
      const { fixture, moves } = await renderEditable();
      const svg = all(fixture, 'curve-svg')[0];
      const key = (k: string): void => {
        svg.dispatchEvent(new KeyboardEvent('keydown', { key: k }));
        fixture.detectChanges();
      };
      expect(svg.getAttribute('aria-describedby')).toBe(
        all(fixture, 'curve-help')[0].getAttribute('id'),
      );

      svg.dispatchEvent(new FocusEvent('focus'));
      key(' ');
      key('ArrowRight');
      key('Escape');
      expect(segmentClasses(fixture)).toEqual(['segment ok', 'segment warn']);
      expect(moves).toEqual([]);

      key(' ');
      key('ArrowRight');
      key('ArrowRight');
      key('Enter');
      expect(moves).toEqual([{ from: 0, to: 2 }]);
    });
  });

  it('ne dessine rien avec moins de deux morceaux analysés', async () => {
    const fixture = await render([item(1, 124, null), item(2, null, null)]);

    expect(all(fixture, 'curve').length).toBe(0);
  });
});
