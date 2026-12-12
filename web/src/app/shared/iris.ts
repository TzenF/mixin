/** Couleurs d'un set sur son disque : une teinte par tonalité, dans l'ordre de la roue de Camelot. */

/** Degrés laissés libres en haut du disque, entre la fin et le début du set. */
export const DISC_GAP = 8;

/** Au-delà, un arrêt de couleur par morceau ne se verrait plus : le set est échantillonné. */
const MAX_STOPS = 180;

/** Teinte (degrés) d'une tonalité Camelot : deux voisines sur la roue ont des teintes voisines ; null si inconnue. */
export function hueOf(key: string | null | undefined): number | null {
  const number = parseInt(key ?? '', 10);
  return Number.isNaN(number) ? null : (555 - 30 * number) % 360;
}

/** Couleur d'une tonalité : majeure (B) plus claire que mineure (A) ; gris bleuté si elle est inconnue. */
export function keyColor(key: string | null): string {
  const hue = hueOf(key);
  return hue === null ? 'hsl(225 18% 43%)' : `hsl(${hue} 88% ${key?.endsWith('B') ? 68 : 56}%)`;
}

/** Couleur d'une tonalité écrite en texte, toujours assez claire pour être lue ; null (couleur du texte) si inconnue. */
export function keyTextColor(key: string | null): string | null {
  const hue = hueOf(key);
  return hue === null ? null : `hsl(${hue} 88% 72%)`;
}

/** Angle (degrés, depuis le haut) du milieu de la place `index` d'un set de `count` morceaux. */
export function placeAngle(index: number, count: number): number {
  return DISC_GAP / 2 + ((index + 0.5) * (360 - DISC_GAP)) / Math.max(1, count);
}

/** Dégradé circulaire CSS d'un set : la couleur de chaque morceau à sa place. */
export function irisGradient(keys: (string | null)[]): string {
  const every = Math.ceil(keys.length / MAX_STOPS);
  const stops = keys.flatMap((key, i) =>
    i % every === 0 ? [`${keyColor(key)} ${placeAngle(i, keys.length).toFixed(1)}deg`] : [],
  );
  const first = keyColor(keys[0] ?? null);
  return `conic-gradient(${[`${first} 0deg`, ...stops, `${first} 360deg`].join(', ')})`;
}

/** Teinte la plus jouée d'un set, ou null si aucun morceau n'est analysé. */
export function mainHue(keys: (string | null)[]): number | null {
  const counts = new Map<number, number>();
  for (const key of keys) {
    const hue = hueOf(key);
    if (hue !== null) {
      counts.set(hue, (counts.get(hue) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).at(0)?.[0] ?? null;
}
