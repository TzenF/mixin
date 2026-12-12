/** Nom d'un set en très grand : sa taille, et où il peut passer à la ligne. */

/** Taille CSS du nom : la plus grande qui garde son mot le plus long sur une ligne. */
export function titleSize(name: string): string {
  const words = name.split(/[\s/]+/).filter((word) => word !== '');
  const longest = Math.max(1, ...words.map((word) => word.length));
  const count = Math.max(1, words.length);
  const fluid = Math.min(11.4, 78 / longest, 28 / count).toFixed(2);
  const max = Math.min(10.75, 70 / longest, 25 / count).toFixed(2);
  return `clamp(2.5rem, ${fluid}vw, max(2.5rem, ${max}rem))`;
}

/** Nom qui peut passer à la ligne après un « / », plutôt qu'au milieu d'un mot. */
export function breakable(name: string): string {
  return name.replaceAll('/', '/​');
}
