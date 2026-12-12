import { KeyMove } from '../../core/api/catalog.service';
import { PlaylistItem, Transition } from '../../core/api/playlist.service';

/** Morceau fictif du set d'essai ; BPM et tonalité inventés, vidéo réelle de la chaîne NoCopyrightSounds. */
interface DemoTrack {
  videoId: string;
  title: string;
  artist: string;
  bpm: number;
  camelot: string;
  /** Enchaînement vers le suivant : type (null = éloigné) et crans sur la roue. */
  next?: { move: KeyMove | null; distance: number };
}

const TRACKS: DemoTrack[] = [
  {
    videoId: 'TW9d8vYrVFQ',
    title: 'Sky High',
    artist: 'Elektronomia',
    bpm: 126,
    camelot: '8A',
    next: { move: 'adjacent', distance: 1 },
  },
  {
    videoId: 'n4tK7LYFxI0',
    title: 'Shine',
    artist: 'Spektrem',
    bpm: 128,
    camelot: '9A',
    next: { move: null, distance: 5 },
  },
  {
    videoId: 'K4DyBUG242c',
    title: 'On & On',
    artist: 'Cartoon, Jéja',
    bpm: 130,
    camelot: '4A',
    next: { move: 'same', distance: 0 },
  },
  {
    videoId: 'J2X5mJ3HDYE',
    title: 'Invincible',
    artist: 'DEAF KEV',
    bpm: 100,
    camelot: '4A',
    next: { move: 'relative', distance: 0 },
  },
  {
    videoId: 'jK2aIUmmdP4',
    title: 'My Heart',
    artist: 'Different Heaven & EH!DE',
    bpm: 102,
    camelot: '4B',
  },
];

/** Écart de tempo au-delà duquel l'essai montre une alerte (%). */
const TEMPO_TOLERANCE = 6;

/** Enchaînement d'un morceau d'essai vers le suivant, ou null pour le dernier. */
function transition(from: DemoTrack, to: DemoTrack | undefined): Transition | null {
  if (to === undefined || from.next === undefined) {
    return null;
  }
  const change = (to.bpm / from.bpm - 1) * 100;
  const tempoOk = Math.abs(change) <= TEMPO_TOLERANCE;
  return {
    key_move: from.next.move,
    key_distance: from.next.distance,
    half_double: false,
    bpm_diff: to.bpm - from.bpm,
    bpm_change: change,
    tempo_ok: tempoOk,
    same_mode: from.camelot.at(-1) === to.camelot.at(-1),
    compatible: tempoOk && from.next.move !== null,
  };
}

/** Le set d'essai, dans la forme que l'API donne aux vrais sets. */
export const DEMO_ITEMS: PlaylistItem[] = TRACKS.map((t, i) => ({
  item_id: i + 1,
  position: i,
  track: {
    id: t.videoId,
    title: t.title,
    artists: [t.artist],
    bpm: t.bpm,
    camelot: t.camelot,
    bpm_source: null,
    key_source: null,
    key_confidence: null,
    analysis_status: 'done',
    favorite: false,
    mine: false,
  },
  transition_to_next: transition(t, TRACKS[i + 1]),
  my_rating: null,
}));

/** Vidéo YouTube de chaque morceau d'essai. */
export const DEMO_VIDEOS: ReadonlyMap<string, string> = new Map(
  TRACKS.map((t) => [t.videoId, t.videoId]),
);
