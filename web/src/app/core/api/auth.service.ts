import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/** Adresse de connexion Spotify : à ouvrir en navigation pleine page (redirection OAuth), pas en XHR. */
export const SPOTIFY_LOGIN_URL = '/api/auth/spotify/login';

/** Page de connexion (« Moi » ou « Démo ») : là où mène tout lien « Se connecter ». */
export const LOGIN_PAGE = '/connexion';

/** Réponse de GET /auth/me (voir backend/app/api/auth.py). */
export interface Me {
  id: string;
  display_name: string;
  spotify_connected: boolean;
  /** Visiteur de la démo : sa copie se réinitialise, et l'appli est réduite. */
  demo: boolean;
}

/** Session de l'utilisateur : qui est connecté, déconnexion. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  /** Utilisateur connecté ; erreur HTTP 401 si personne ne l'est. */
  me(): Observable<Me> {
    return this.http.get<Me>('/api/auth/me');
  }

  /** Ouvre une démo : un visiteur jetable avec sa copie du set (429 si trop, 503 sans vitrine). */
  startDemo(): Observable<Me> {
    return this.http.post<Me>('/api/demo', null);
  }

  /** Remet la copie du visiteur de la démo dans son état d'origine. */
  resetDemo(): Observable<void> {
    return this.http.post<void>('/api/demo/reset', null);
  }

  /** Ferme la session courante. */
  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', null);
  }
}
