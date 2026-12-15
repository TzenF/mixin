import type { KeyMove } from '../core/api/catalog.service';

/** Adresse des données de la démo, relative à la base du site (écrites par `make showcase-static`). */
export const DEMO_DATA_URL = 'demo/demo-data.json';

/** Version du format attendu (backend/app/services/showcase_static.py, STATIC_FORMAT_VERSION). */
export const DEMO_FORMAT_VERSION = 1;

/** Un morceau de la démo : valeurs relues dans Rekordbox, et sa vidéo YouTube. */
export interface DemoTrack {
  id: string;
  title: string;
  artists: string[];
  bpm: number;
  camelot: string;
  duration_ms: number | null;
  video_id: string;
}

/**
 * Enchaînement de `source` vers `target`, calculé par les fonctions SQL `transition` et `transition_score` :
 * key_move, key_distance, half_double, bpm_diff (relatif), bpm_change (%), compatible, score (null si incompatible).
 */
export type DemoPairRow = [
  string,
  string,
  KeyMove | null,
  number,
  boolean,
  number,
  number,
  boolean,
  number | null,
];

/** Contenu du fichier de la démo. */
export interface DemoData {
  version: number;
  bpm_tolerance: number;
  set_name: string;
  tracks: DemoTrack[];
  set: string[];
  reserve: string[];
  pairs: DemoPairRow[];
}
