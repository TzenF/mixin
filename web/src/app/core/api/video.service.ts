import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Vidéo YouTube d'un morceau : lien collé à la main, ou trouvée par une recherche. */
export interface TrackVideo {
  video_id: string;
  origin: 'manual' | 'search';
}

/** Vidéo YouTube de chaque morceau (la même pour tous les utilisateurs). */
@Injectable({ providedIn: 'root' })
export class VideoService {
  private readonly http = inject(HttpClient);

  /** Vidéo du morceau ; 404 s'il n'en a pas encore. */
  get(trackId: string): Observable<TrackVideo> {
    return this.http.get<TrackVideo>(this.url(trackId));
  }

  /** Associe au morceau la vidéo de ce lien ; 422 si ce n'est pas une vidéo YouTube. */
  set(trackId: string, link: string): Observable<TrackVideo> {
    return this.http.put<TrackVideo>(this.url(trackId), { link });
  }

  /** Adresse de la vidéo d'un morceau. */
  private url(trackId: string): string {
    return `/api/tracks/${encodeURIComponent(trackId)}/video`;
  }
}
