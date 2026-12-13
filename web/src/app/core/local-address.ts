/**
 * Adresse à ouvrir à la place de celle-ci, ou null si elle convient.
 *
 * YouTube refuse presque toute la musique à une page ouverte sur `127.0.0.1` ; la même appli répond sur `localhost`.
 */
export function betterLocalAddress(href: string): string | null {
  const url = new URL(href);
  if (url.hostname !== '127.0.0.1') {
    return null;
  }
  url.hostname = 'localhost';
  return url.href;
}
