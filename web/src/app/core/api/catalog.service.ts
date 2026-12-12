import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import type { Transition } from './playlist.service';

/** Où en est l'analyse audio d'un morceau. */
/** not_requested : morceau d'une source manuelle de l'Explorer, analysé seulement sur demande. */
export type AnalysisStatus = 'pending' | 'done' | 'no_preview' | 'failed' | 'not_requested';

/** Ordre du catalogue. */
export type CatalogSort = 'title' | 'bpm' | 'key' | 'rank';

/** Un morceau du catalogue (voir backend/app/api/tracks.py) ; bpm et camelot à null sans analyse. */
export interface CatalogTrack {
  id: string;
  title: string;
  artists: string[];
  bpm: number | null;
  camelot: string | null;
  bpm_source: string | null;
  key_source: string | null;
  key_confidence: number | null;
  analysis_status: AnalysisStatus;
  favorite: boolean;
  /** Dans une de mes playlists ou en favori. */
  mine: boolean;
  /** Place dans la source de l'Explorer (1 = premier), null hors source. */
  rank?: number | null;
  /** Avec combien de morceaux de la playlist demandée (`fitsPlaylist`) il s'enchaîne ; null : aucun ou déjà dedans. */
  fit_count?: number | null;
  /** Durée du morceau entier (Spotify ou Deezer), ou null si inconnue. */
  duration_ms?: number | null;
}

/** Une page du catalogue ; total = nombre de morceaux qui passent les filtres. */
export interface CatalogPage {
  total: number;
  items: CatalogTrack[];
}

/** Type d'enchaînement de tonalité (roue Camelot). */
export type KeyMove = 'same' | 'adjacent' | 'relative' | 'diagonal' | 'energy_shift';

/** Un morceau qui fait le pont entre A et B : A → lui et lui → B passent (voir backend/app/api/tracks.py). */
export interface Bridge {
  track_id: string;
  title: string;
  artists: string[];
  bpm: number;
  camelot: string;
  /** Le plus faible des deux enchaînements. */
  score: number;
  favorite: boolean;
  /** Dans une de mes playlists ou en favori. */
  mine: boolean;
  /** A → ce morceau. */
  incoming: Transition;
  incoming_score: number;
  /** Ce morceau → B. */
  outgoing: Transition;
  outgoing_score: number;
}

/** Un chemin de A à B en plusieurs morceaux (voir backend/app/api/tracks.py). */
export interface SetPath {
  /** Les morceaux entre A et B, dans l'ordre. */
  tracks: CatalogTrack[];
  /** Chaque enchaînement : A → 1er morceau, …, dernier morceau → B. */
  steps: { transition: Transition; score: number }[];
  /** Le plus faible des enchaînements. */
  score: number;
}

/** Une place où insérer un morceau dans ma playlist (voir backend/app/api/tracks.py). */
export interface Placement {
  /** Position d'insertion (0 = en tête). */
  position: number;
  /** Morceau juste avant (place à partir de 1), ou null en ouverture. */
  before: { place: number; title: string } | null;
  /** Morceau juste après, ou null en fin. */
  after: { place: number; title: string } | null;
  /** Avant → ce morceau ; null : rien avant, ou pas analysé. */
  incoming: Transition | null;
  /** Ce morceau → après ; null : rien après, ou pas analysé. */
  outgoing: Transition | null;
  /** L'enchaînement avant → après était éloigné (tempo ou tonalité), et ce morceau fait le lien. */
  repairs: boolean;
  score: number;
}

/** Mes morceaux comptés par tonalité (« 8A ») et par tranche de 2 BPM (« 124 » = 124 à moins de 126). */
export interface LibraryMap {
  tracks: number;
  keys: Record<string, number>;
  bpm_bins: Record<string, number>;
}

/** Ma note d'un enchaînement A → B (1 à 5) et mon commentaire éventuel. */
export interface TransitionRating {
  rating: number;
  comment: string | null;
}

/** Un morceau qui s'enchaîne bien après le morceau de départ (voir backend/app/api/tracks.py). */
export interface Suggestion {
  track_id: string;
  title: string;
  artists: string[];
  bpm: number;
  camelot: string;
  key_move: KeyMove;
  /** Vrai si l'enchaînement passe par un demi- ou double tempo. */
  half_double: boolean;
  bpm_diff_pct: number;
  score: number;
  favorite: boolean;
  /** Ma note de l'enchaînement départ → ce morceau, ou null. */
  my_rating: TransitionRating | null;
}

/** Réglages des suggestions. */
export interface SuggestionOptions {
  scope: 'mine' | 'all';
  /** Écart de BPM accepté, en fraction (0.06 = ±6 %). */
  bpmTolerance: number;
  /** Seulement mes favoris. */
  favoritesOnly: boolean;
}

/** Correction à envoyer : un champ absent reste tel quel ; à null, ma correction de ce champ est annulée. */
export interface CorrectionChanges {
  bpm?: number | null;
  key?: string | null;
}

/** Temps d'un extrait (s) et BPM mesuré par Essentia sur ce même extrait (jamais une correction : l'audio). */
export interface BeatGrid {
  bpm: number;
  beats: number[];
}

/** URL d'un extrait Deezer, à lire tout de suite ; null = expiration inconnue, pas de temps (beat_grid). */
export interface Preview {
  url: string;
  expires_at: string | null;
  beat_grid: BeatGrid | null;
}

/** Tonalité affichée après une correction perso. */
export interface KeyCorrected {
  camelot: string;
  key_source: 'manual';
}

/** Filtres, tri et page demandés ; une chaîne vide ou null = pas de filtre. */
export interface CatalogQuery {
  /** mine : mes morceaux ; all : tous ; new : ceux qui ne sont pas à moi. */
  scope: 'mine' | 'all' | 'new';
  q: string;
  bpmMin: number | null;
  bpmMax: number | null;
  key: string;
  status: AnalysisStatus | '';
  sort: CatalogSort;
  limit: number;
  offset: number;
  /** Seulement mes favoris. */
  favoritesOnly: boolean;
  /** Seulement les morceaux de cette source de l'Explorer, ou null. */
  source: string | null;
  /** Playlist (la playlist en cours) avec laquelle compter les enchaînements de chaque morceau, ou null. */
  fitsPlaylist: string | null;
  /** Seulement les morceaux qui s'enchaînent avec `fitsPlaylist`. */
  fitsOnly: boolean;
}

/** Catalogue des morceaux : les miens (playlists importées) ou tous. */
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);

  /** Une page du catalogue ; erreur 401 si personne n'est connecté. */
  tracks(query: CatalogQuery): Observable<CatalogPage> {
    let params = new HttpParams()
      .set('scope', query.scope)
      .set('sort', query.sort)
      .set('limit', query.limit)
      .set('offset', query.offset);
    const optional: Record<string, string | number | null> = {
      q: query.q.trim(),
      bpm_min: query.bpmMin,
      bpm_max: query.bpmMax,
      key: query.key.trim(),
      status: query.status,
    };
    for (const [name, value] of Object.entries(optional)) {
      if (value !== null && value !== '') {
        params = params.set(name, value);
      }
    }
    if (query.favoritesOnly) {
      params = params.set('favorites', true);
    }
    if (query.source !== null) {
      params = params.set('source', query.source);
    }
    if (query.fitsPlaylist !== null) {
      params = params.set('fits', query.fitsPlaylist);
      if (query.fitsOnly) {
        params = params.set('fits_only', true);
      }
    }
    return this.http.get<CatalogPage>('/api/tracks', { params });
  }

  /** Inverse majeur/mineur de la tonalité affichée (8A -> 11B), pour moi seulement ; 409 sans tonalité. */
  flipMode(trackId: string): Observable<KeyCorrected> {
    return this.http.post<KeyCorrected>(
      `/api/tracks/${encodeURIComponent(trackId)}/key/flip-mode`,
      null,
    );
  }

  /** Un morceau et ses valeurs affichées ; 404 s'il n'existe pas. */
  track(trackId: string): Observable<CatalogTrack> {
    return this.http.get<CatalogTrack>(`/api/tracks/${encodeURIComponent(trackId)}`);
  }

  /** Morceaux qui s'enchaînent bien après ce morceau, du meilleur au moins bon. */
  suggestions(trackId: string, options: SuggestionOptions): Observable<Suggestion[]> {
    let params = new HttpParams()
      .set('scope', options.scope)
      .set('bpm_tolerance', options.bpmTolerance);
    if (options.favoritesOnly) {
      params = params.set('favorites', true);
    }
    return this.http.get<Suggestion[]>(`/api/tracks/${encodeURIComponent(trackId)}/suggestions`, {
      params,
    });
  }

  /** Morceaux qui font le pont entre `fromId` et `toId` (les miens, ou tous avec scope « all »). */
  bridges(fromId: string, toId: string, scope: 'mine' | 'all', limit = 5): Observable<Bridge[]> {
    const params = new HttpParams().set('scope', scope).set('limit', limit);
    return this.http.get<Bridge[]>(
      `/api/tracks/${encodeURIComponent(fromId)}/bridges/${encodeURIComponent(toId)}`,
      { params },
    );
  }

  /** Jusqu'à 3 chemins de 1 à 4 morceaux pour aller de `fromId` à `toId`. */
  paths(fromId: string, toId: string, scope: 'mine' | 'all'): Observable<SetPath[]> {
    return this.http.get<SetPath[]>(
      `/api/tracks/${encodeURIComponent(fromId)}/paths/${encodeURIComponent(toId)}`,
      { params: new HttpParams().set('scope', scope) },
    );
  }

  /** Les meilleures places pour ce morceau dans ma playlist (au plus 5). */
  placements(trackId: string, playlistId: string): Observable<Placement[]> {
    return this.http.get<Placement[]>(`/api/tracks/${encodeURIComponent(trackId)}/placements`, {
      params: new HttpParams().set('playlist', playlistId),
    });
  }

  /** Carte de ma bibliothèque : mes morceaux par tonalité et par tranche de BPM. */
  libraryMap(): Observable<LibraryMap> {
    return this.http.get<LibraryMap>('/api/tracks/library-map');
  }

  /** Met le morceau dans mes favoris, ou l'en retire. */
  setFavorite(trackId: string, favorite: boolean): Observable<void> {
    const url = `/api/tracks/${encodeURIComponent(trackId)}/favorite`;
    return favorite ? this.http.put<void>(url, null) : this.http.delete<void>(url);
  }

  /** Corrige le BPM et/ou la tonalité (pour moi seulement) ; renvoie le morceau mis à jour. */
  correct(trackId: string, changes: CorrectionChanges): Observable<CatalogTrack> {
    return this.http.patch<CatalogTrack>(
      `/api/tracks/${encodeURIComponent(trackId)}/correction`,
      changes,
    );
  }

  /** Demande l'analyse du morceau (« non analysé » passe en attente : il entre au catalogue une fois analysé). */
  requestAnalysis(trackId: string): Observable<{ job_id: string | null }> {
    return this.http.post<{ job_id: string | null }>(
      `/api/tracks/${encodeURIComponent(trackId)}/analysis`,
      null,
    );
  }

  /** URL neuve de l'extrait (valable ~15 min) ; 404 avec `reason` s'il n'y en a pas, 503 si Deezer flanche. */
  preview(trackId: string): Observable<Preview> {
    return this.http.get<Preview>(`/api/tracks/${encodeURIComponent(trackId)}/preview`);
  }
}
