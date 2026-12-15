import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { of, switchMap, throwError } from 'rxjs';
import { STATIC_DEMO } from '../core/build-mode';
import { DemoBackend } from './demo-backend';
import { DemoSession } from './demo-session';

/** Chemin après `/api` (ex. « /playlists »), ou null pour une adresse qui n'est pas celle de l'API. */
export function apiPath(url: string): string | null {
  const match = /^\/api(\/[^?]*)?(?:\?.*)?$/.exec(url);
  return match ? (match[1] ?? '/') : null;
}

/**
 * Répond aux appels de l'API à la place du serveur quand l'onglet est dans la démo, et toujours dans le build de
 * la démo statique (où il n'y a pas de serveur : hors de la démo, tout répond 401).
 */
export const demoInterceptor: HttpInterceptorFn = (request, next) => {
  const path = apiPath(request.url);
  const session = inject(DemoSession);
  const starting = request.method === 'POST' && path === '/demo';
  if (path === null || (!STATIC_DEMO && !session.active() && !starting)) {
    return next(request);
  }
  if (!session.active() && !starting) {
    return throwError(
      () =>
        new HttpErrorResponse({ status: 401, error: { detail: 'Non connecté' }, url: request.url }),
    );
  }
  return inject(DemoBackend)
    .server()
    .pipe(
      switchMap((server) => {
        const answer = server.handle({
          method: request.method,
          path,
          params: request.params,
          body: request.body,
        });
        if (answer.status < 400) {
          if (starting) {
            session.start();
          } else if (path === '/auth/logout') {
            session.stop();
          }
          return of(
            new HttpResponse({ status: answer.status, body: answer.body, url: request.url }),
          );
        }
        return throwError(
          () =>
            new HttpErrorResponse({ status: answer.status, error: answer.body, url: request.url }),
        );
      }),
    );
};
