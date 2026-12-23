import { DemoData } from './demo-data';

/**
 * Petites données de démo pour les tests : un set de deux morceaux et une réserve d'un morceau.
 * Les paires reprennent ce que renvoient les fonctions SQL pour ces valeurs (voir test_showcase_static.py).
 */
export const DEMO_TEST_DATA: DemoData = {
  version: 3,
  bpm_tolerance: 0.06,
  set_name: 'Mon set',
  tracks: [
    {
      id: 'demo-01',
      title: 'Un',
      artists: ['Alpha'],
      bpm: 120,
      camelot: '8A',
      duration_ms: 200000,
      video_id: 'aaaaaaaaaaa',
    },
    {
      id: 'demo-02',
      title: 'Deux',
      artists: ['Bravo'],
      bpm: 122,
      camelot: '9A',
      duration_ms: 180000,
      video_id: 'bbbbbbbbbbb',
    },
    {
      id: 'demo-03',
      title: 'Trois',
      artists: ['Alpha', 'Charlie'],
      bpm: 121,
      camelot: '8A',
      duration_ms: null,
      video_id: 'ccccccccccc',
    },
  ],
  set: ['demo-01', 'demo-02'],
  reserve: ['demo-03'],
  pairs: [
    ['demo-01', 'demo-02', 'adjacent', 1, false, 0.0167, 1.7, true, 0.912],
    ['demo-01', 'demo-03', 'same', 0, false, 0.0083, 0.8, true, 0.977],
    ['demo-02', 'demo-01', 'adjacent', 1, false, 0.0164, -1.6, true, 0.913],
    ['demo-02', 'demo-03', 'adjacent', 1, false, 0.0082, -0.8, true, 0.957],
    ['demo-03', 'demo-01', 'same', 0, false, 0.0083, -0.8, true, 0.978],
    ['demo-03', 'demo-02', null, 5, false, 0.0083, 0.8, false, null],
  ],
  // Les compatibles de `pairs` à 6 % ; à 1 %, seuls les écarts sous 1 % restent.
  suggestions: {
    '0.01': [
      ['demo-01', 'demo-03', 'same', false, 0.0083, 0.98],
      ['demo-02', 'demo-03', 'adjacent', false, 0.0082, 0.96],
      ['demo-03', 'demo-01', 'same', false, 0.0083, 0.98],
    ],
    '0.06': [
      ['demo-01', 'demo-02', 'adjacent', false, 0.0167, 0.912],
      ['demo-01', 'demo-03', 'same', false, 0.0083, 0.977],
      ['demo-02', 'demo-01', 'adjacent', false, 0.0164, 0.913],
      ['demo-02', 'demo-03', 'adjacent', false, 0.0082, 0.957],
      ['demo-03', 'demo-01', 'same', false, 0.0083, 0.978],
    ],
  },
  // Places dans `tracks` : seul demo-03 → demo-02 ne passe pas, demo-01 fait le pont.
  bridges: [
    [0, 2, [1]],
    [1, 0, [2]],
    [1, 2, [0]],
    [2, 1, [0]],
  ],
  paths: [],
};
