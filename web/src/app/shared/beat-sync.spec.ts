import { BeatGrid } from '../core/api/catalog.service';
import { gridMatchesBpm, planSyncedTransition } from './beat-sync';

/** Temps réguliers à ce BPM, sur 30 s, à partir de `first`. */
function grid(bpm: number, first = 0.45): BeatGrid {
  const beats: number[] = [];
  for (let t = first; t < 30; t += 60 / bpm) {
    beats.push(t);
  }
  return { bpm, beats };
}

describe('planSyncedTransition', () => {
  it('pose le premier temps de B sur un temps de A, 8 temps avant la fin, et met B au tempo de A', () => {
    const a = grid(124.1);
    const b = grid(124.9, 0.511);
    const plan = planSyncedTransition(a, b);

    expect(plan).not.toBeNull();
    const first = a.beats.length - 2 - 8;
    expect(plan?.beatA).toBe(a.beats[first]);
    expect(plan?.startA).toBeCloseTo(a.beats[first] - 6);
    expect(plan?.fadeSeconds).toBeCloseTo((8 * 60) / 124.1); // 8 temps de A
    expect(plan?.startB).toBe(0.511);
    expect(plan?.rate).toBeCloseTo(124.1 / 124.9, 6);
  });

  it('saute les temps de B des toutes premières millisecondes', () => {
    expect(planSyncedTransition(grid(128), grid(128, 0.05))?.startB).toBeCloseTo(0.05 + 60 / 128);
  });

  it('refuse au-delà de 2 % d’écart de tempo (la hauteur sonnerait faux), et donc ½ ou ×2', () => {
    expect(planSyncedTransition(grid(128), grid(125.6))).not.toBeNull(); // 1,9 %
    expect(planSyncedTransition(grid(128), grid(124.3))).toBeNull(); // 3 %
    expect(planSyncedTransition(grid(128), grid(64))).toBeNull();
  });

  it('refuse des temps absents, trop peu nombreux, ou qui ne collent pas au BPM', () => {
    expect(planSyncedTransition(null, grid(128))).toBeNull();
    expect(planSyncedTransition({ bpm: 128, beats: [0.5, 0.97, 1.44] }, grid(128))).toBeNull();
    const halfBeats = { bpm: 128, beats: grid(256).beats }; // Essentia a marqué les demi-temps
    expect(planSyncedTransition(grid(128), halfBeats)).toBeNull();
  });
});

describe('gridMatchesBpm', () => {
  it('accepte des temps irréguliers autour du BPM, refuse les demi-temps', () => {
    const irregular = { bpm: 124.9, beats: grid(124.9).beats.map((t, i) => t + (i % 3) * 0.012) };
    expect(gridMatchesBpm(irregular)).toBe(true);
    expect(gridMatchesBpm({ bpm: 128, beats: grid(256).beats })).toBe(false);
    expect(gridMatchesBpm({ bpm: 128, beats: [1] })).toBe(false);
  });
});
