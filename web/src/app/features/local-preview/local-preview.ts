import { UnavailableReason } from '../../shared/unavailable/unavailable';

/** Page de la version locale montrée en aperçu dans la démo : ce qu'elle fait, et une capture réelle. */
export interface LocalPreview {
  title: string;
  description: string;
  reason: UnavailableReason;
  /** Capture de la version locale, dans `public/demo/` (chemin relatif : le site est dans un sous-dossier). */
  image: string;
  /** Taille affichée, en pixels (la moitié du fichier) : la place est réservée avant le chargement. */
  width: number;
  height: number;
  alt: string;
}

/** Les pages en aperçu, par nom de route (`data.preview`). */
export const LOCAL_PREVIEWS = {
  explore: {
    title: 'Explorer',
    description:
      'Des morceaux à découvrir dans les tops et les playlists éditoriales de Deezer, mis à jour ' +
      "chaque jour, analysés puis classés selon leur accord avec la bibliothèque de l'utilisateur.",
    reason: 'deezer',
    image: 'demo/apercu-explorer.webp',
    width: 1000,
    height: 532,
    alt: "Page Explorer de la version locale : liste de morceaux venus de Deezer, avec BPM, tonalité et nombre d'enchaînements possibles.",
  },
  spotify: {
    title: 'Importer de Spotify',
    description:
      "Les playlists Spotify de l'utilisateur s'importent en un clic pour devenir des sets ; un set " +
      "terminé repart vers Spotify dans l'ordre choisi.",
    reason: 'spotify',
    image: 'demo/apercu-spotify.webp',
    width: 1000,
    height: 532,
    alt: "Page d'import de la version locale : les playlists Spotify du compte, chacune avec son bouton d'import.",
  },
} as const satisfies Record<string, LocalPreview>;

/** Nom d'une page en aperçu. */
export type LocalPreviewName = keyof typeof LOCAL_PREVIEWS;
