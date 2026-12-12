import { KeyMove } from '../core/api/catalog.service';
import { Transition } from '../core/api/playlist.service';

/** Libellé de chaque type d'enchaînement de tonalité (suggestions, playlists). */
export const KEY_MOVE_LABELS: Record<KeyMove, string> = {
  same: 'Même tonalité',
  adjacent: 'Tonalité voisine',
  relative: 'Relative (mineur ↔ majeur)',
  diagonal: 'Diagonale (±1 et mineur ↔ majeur)',
  energy_shift: "Saut de 2 (montée d'énergie)",
};

/** Écart de BPM signé, pour l'affichage : « +1,2 % », « −3,0 % », « 0,0 % ». */
export function formatBpmChange(percent: number): string {
  const sign = percent > 0 ? '+' : percent < 0 ? '−' : '';
  return `${sign}${Math.abs(percent).toFixed(1).replace('.', ',')} %`;
}

/**
 * Enchaînement affiché entre deux morceaux. Seul le tempo alerte (`warn`, ⚠) : une tonalité éloignée (`far`) est une
 * information, pas un défaut, car à l'oreille elle passe souvent. `unknown` : un morceau n'est pas analysé.
 */
export interface TransitionView {
  kind: 'ok' | 'far' | 'warn' | 'unknown';
  text: string;
}

/** « Aucun saut de tempo », « 1 saut de tempo ⚠ », « 3 sauts de tempo ⚠ » : le bilan d'un set. */
export function tempoJumps(count: number): string {
  return count === 0 ? 'Aucun saut de tempo' : `${count} saut${count > 1 ? 's' : ''} de tempo ⚠`;
}

/** Texte de l'enchaînement : « → +0,8 % · Tonalité voisine », « → +0,8 % · Tonalité éloignée (5 crans) », « ⚠ tempo +8,0 % »… */
export function describeTransition(t: Transition | null): TransitionView {
  if (t === null) {
    return { kind: 'unknown', text: '? Enchaînement inconnu (morceau non analysé)' };
  }
  const tempo = t.half_double ? '½ / ×2 tempo' : formatBpmChange(t.bpm_change);
  if (t.compatible && t.key_move) {
    return { kind: 'ok', text: `→ ${tempo} · ${KEY_MOVE_LABELS[t.key_move]}` };
  }
  const steps = `${t.key_distance} cran${t.key_distance > 1 ? 's' : ''}`;
  const far = `tonalité éloignée (${steps}${t.same_mode ? '' : ' et mineur ↔ majeur'})`;
  if (t.tempo_ok) {
    return { kind: 'far', text: `→ ${tempo} · T${far.slice(1)}` };
  }
  const jump = `⚠ tempo ${formatBpmChange(t.bpm_change)}`;
  return { kind: 'warn', text: t.key_move ? jump : `${jump} et ${far}` };
}
