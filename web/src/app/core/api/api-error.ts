import { HttpErrorResponse } from '@angular/common/http';

/** Raison lisible par le programme (`reason`) d'une erreur d'API, ou null. */
export function apiErrorReason(err: HttpErrorResponse): string | null {
  const body: unknown = err.error;
  return typeof body === 'object' &&
    body !== null &&
    'reason' in body &&
    typeof body.reason === 'string'
    ? body.reason
    : null;
}

/** Message lisible d'une erreur d'API : le `detail` renvoyé par FastAPI s'il existe, sinon `fallback`. */
export function apiErrorMessage(err: HttpErrorResponse, fallback: string): string {
  const body: unknown = err.error;
  if (
    typeof body === 'object' &&
    body !== null &&
    'detail' in body &&
    typeof body.detail === 'string'
  ) {
    return body.detail;
  }
  return fallback;
}
