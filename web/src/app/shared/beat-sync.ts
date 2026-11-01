/**
 * Calage d'un enchaînement sur le tempo (spike 03, spikes/README.md) : le premier temps de B posé sur un temps de A,
 * B lu à la vitesse de A façon vinyle (la hauteur bouge avec la vitesse), fondu sur 8 temps.
 */

import { BeatGrid } from '../core/api/catalog.service';

/** Réglages du calage. */
export const BEAT_SYNC = {
  /** Écart de tempo maximal : au-delà, la hauteur de B sonne faux (jugé à l'oreille entre 1,3 et 2,9 %). */
  maxTempoGap: 0.02,
  /** Écart toléré entre l'intervalle médian des temps et le BPM ; au-delà, un temps tous les demi-temps (ou un sur deux). */
  maxGridMismatch: 0.15,
  /** Durée du fondu, en temps de A. */
  fadeBeats: 8,
  /** Secondes de A avant le fondu (comme le fondu simple : 10 s de A dont 4 de fondu). */
  leadSeconds: 6,
  /** Secondes de B après le fondu. */
  afterSeconds: 8,
  /** Premier temps de B utilisé : on saute ceux des toutes premières millisecondes, moins fiables. */
  firstBeatAfter: 0.2,
} as const;

/** Déroulé d'un enchaînement calé : positions dans les extraits (s) et vitesse de lecture de B. */
export interface SyncPlan {
  /** Position de départ dans l'extrait de A. */
  startA: number;
  /** Temps de A sur lequel tombe le premier temps de B (début du fondu). */
  beatA: number;
  /** Durée du fondu, en secondes. */
  fadeSeconds: number;
  /** Position de départ dans l'extrait de B (son premier temps). */
  startB: number;
  /** Vitesse de lecture de B (1,01 = 1 % plus vite). */
  rate: number;
}

/** Vrai si les temps tombent bien au rythme du BPM (sinon Essentia a marqué les demi-temps, ou un temps sur deux). */
export function gridMatchesBpm(grid: BeatGrid): boolean {
  const gaps = grid.beats.slice(1).map((t, i) => t - grid.beats[i]);
  if (gaps.length === 0 || grid.bpm <= 0) {
    return false;
  }
  const median = [...gaps].sort((x, y) => x - y)[Math.floor(gaps.length / 2)];
  return Math.abs((median * grid.bpm) / 60 - 1) <= BEAT_SYNC.maxGridMismatch;
}

/**
 * Plan d'un enchaînement calé de A vers B, ou null : temps absents ou incohérents avec le BPM, ou tempos trop
 * éloignés (au-delà de 2 % ; un rapport ½ ou ×2 est donc refusé aussi). La vitesse vient du BPM d'Essentia, plus
 * fiable que l'écart entre deux temps (temps irréguliers en début d'extrait, arrondis à environ 12 ms).
 */
export function planSyncedTransition(a: BeatGrid | null, b: BeatGrid | null): SyncPlan | null {
  if (!a || !b || !gridMatchesBpm(a) || !gridMatchesBpm(b)) {
    return null;
  }
  const rate = a.bpm / b.bpm;
  if (Math.abs(rate - 1) > BEAT_SYNC.maxTempoGap) {
    return null;
  }
  const last = a.beats.length - 2; // l'avant-dernier temps : le dernier peut être coupé par la fin de l'extrait
  const first = last - BEAT_SYNC.fadeBeats;
  const startB = b.beats.find((t) => t >= BEAT_SYNC.firstBeatAfter);
  if (first < 0 || startB === undefined) {
    return null;
  }
  const beatA = a.beats[first];
  return {
    startA: Math.max(0, beatA - BEAT_SYNC.leadSeconds),
    beatA,
    fadeSeconds: a.beats[last] - beatA,
    startB,
    rate,
  };
}
