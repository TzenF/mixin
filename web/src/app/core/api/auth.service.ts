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
}

/** Réponse de GET /auth/options : les connexions proposées en plus de Spotify. */
export interface LoginOptions {
  /** Vrai si le compte d'essai local s'ouvre sans mot de passe (`DEV_LOGIN=true`, jamais en production). */
  dev_login: boolean;
}

/** Session de l'utilisateur : qui est connecté, déconnexion. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  /** Utilisateur connecté ; erreur HTTP 401 si personne ne l'est. */
  me(): Observable<Me> {
    return this.http.get<Me>('/api/auth/me');
  }

  /** Connexions proposées par ce serveur en plus de Spotify. */
  loginOptions(): Observable<LoginOptions> {
    return this.http.get<LoginOptions>('/api/auth/options');
  }

  /** Ouvre le compte d'essai local, sans mot de passe ; erreur HTTP 409 s'il n'est pas chargé. */
  devLogin(): Observable<void> {
    return this.http.post<void>('/api/auth/dev-login', null);
  }

  /** Ouvre la démo (répondu par le faux serveur de la démo, jamais par le vrai). */
  startDemo(): Observable<Me> {
    return this.http.post<Me>('/api/demo', null);
  }

  /** Remet la démo dans son état d'origine (la page est ensuite rechargée). */
  resetDemo(): Observable<void> {
    return this.http.post<void>('/api/demo/reset', null);
  }

  /** Ferme la session courante. */
  logout(): Observable<void> {
    return this.http.post<void>('/api/auth/logout', null);
  }
}
