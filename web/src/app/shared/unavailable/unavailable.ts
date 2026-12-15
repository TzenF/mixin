/** Pourquoi une fonction manque à la démo en ligne : la raison réelle, jamais une raison inventée. */
export type UnavailableReason = 'deezer' | 'spotify' | 'server';

/** Texte affiché pour chaque raison (conditions relues : Deezer le 27/10/2026, Spotify le 08/12/2026). */
export const UNAVAILABLE_MESSAGES: Record<UnavailableReason, string> = {
  deezer:
    "Indisponible en ligne pour des raisons légales : l'analyse audio s'appuie sur les extraits Deezer, " +
    "dont les conditions d'utilisation interdisent l'analyse. Elle fonctionne dans la version locale.",
  spotify:
    "Indisponible en ligne pour des raisons légales : les conditions de l'API Spotify limitent l'accès " +
    'à cinq comptes déclarés à la main. Elle fonctionne dans la version locale.',
  server:
    "Disponible dans la version locale : cette fonction a besoin du serveur de l'application, " +
    'absent de la démo en ligne.',
};
