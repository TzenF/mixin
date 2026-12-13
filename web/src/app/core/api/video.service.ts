import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, throwError } from 'rxjs';
import { apiErrorReason } from './api-error';

/** Vidéo YouTube d'un morceau : lien collé à la main, ou trouvée par une recherche. */
export interface TrackVideo {
  video_id: string;
  origin: 'manual' | 'search';
}

/** Vidéo YouTube de chaque morceau (la même pour tous les utilisateurs). */
@Injectable({ providedIn: 'root' })
export class VideoService {
  private readonly http = inject(HttpClient);

  /** Vidéo du morceau, cherchée sur YouTube s'il n'en a pas encore ; 404 avec `reason` si rien n'est trouvé. */
  find(trackId: string): Observable<TrackVideo> {
    const url = this.url(trackId);
    return this.http
      .get<TrackVideo>(url)
      .pipe(
        catchError((err: HttpErrorResponse) =>
          apiErrorReason(err) === 'no_video'
            ? this.http.post<TrackVideo>(`${url}/search`, null)
            : throwError(() => err),
        ),
      );
  }

  /** Vidéo suivante quand YouTube refuse celle-ci ; 404 avec `reason` s'il n'y en a plus. */
  next(trackId: string, blocked: string): Observable<TrackVideo> {
    return this.http.post<TrackVideo>(`${this.url(trackId)}/next`, { blocked });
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
