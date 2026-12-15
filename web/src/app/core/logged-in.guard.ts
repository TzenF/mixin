import { inject } from '@angular/core';
import { CanMatchFn } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { AuthService } from './api/auth.service';

/** Laisse passer si quelqu'un est connecté ; sinon la route suivante prend le relais (la landing page). */
export const loggedIn: CanMatchFn = () =>
  inject(AuthService)
    .me()
    .pipe(
      map(() => true),
      catchError(() => of(false)),
    );
