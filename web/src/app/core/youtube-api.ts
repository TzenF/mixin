import { InjectionToken } from '@angular/core';

/** Ce qu'on utilise du lecteur YouTube (API IFrame : developers.google.com/youtube/iframe_api_reference). */
export interface YouTubePlayer {
  loadVideoById(videoId: string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  getCurrentTime(): number;
  getDuration(): number;
  destroy(): void;
}

/** Réglages passés à la création du lecteur. */
export interface YouTubePlayerOptions {
  host: string;
  width: string;
  height: string;
  playerVars: Record<string, string | number>;
  events: {
    onReady: () => void;
    onStateChange: (event: { data: number }) => void;
    onError: (event: { data: number }) => void;
    /** Le navigateur a refusé de lancer le son sans un clic (Safari, à la première écoute). */
    onAutoplayBlocked: () => void;
  };
}

/** API de YouTube, une fois son script chargé. */
export interface YouTubeApi {
  Player: new (element: HTMLElement, options: YouTubePlayerOptions) => YouTubePlayer;
}

declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

/** Charge l'API de YouTube ; remplacée par un faux dans les tests. */
export const YOUTUBE_API = new InjectionToken<() => Promise<YouTubeApi>>('YOUTUBE_API', {
  providedIn: 'root',
  factory: () => loadYouTubeApi,
});

/** Ajoute le script de YouTube à la page (une seule fois) et attend son signal. */
function loadYouTubeApi(): Promise<YouTubeApi> {
  return new Promise((resolve, reject) => {
    if (window.YT?.Player) {
      resolve(window.YT);
      return;
    }
    window.onYouTubeIframeAPIReady = () => (window.YT ? resolve(window.YT) : reject(new Error()));
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      script.remove();
      reject(new Error('Script YouTube bloqué'));
    };
    document.head.append(script);
  });
}
