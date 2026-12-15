import { HttpBackend, HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay } from 'rxjs';
import { DEMO_DATA_URL, DEMO_FORMAT_VERSION, DemoData } from './demo-data';
import { DemoServer } from './demo-server';

/** Charge les données de la démo une fois, à la première requête, et garde le faux serveur en mémoire. */
@Injectable({ providedIn: 'root' })
export class DemoBackend {
  /** Client sans intercepteur : la lecture du fichier ne repasse pas par le faux serveur. */
  private readonly http = new HttpClient(inject(HttpBackend));
  private server$: Observable<DemoServer> | null = null;

  /** Le faux serveur, prêt une fois le fichier lu. */
  server(): Observable<DemoServer> {
    this.server$ ??= this.http.get<DemoData>(DEMO_DATA_URL).pipe(
      map((data) => {
        if (data.version !== DEMO_FORMAT_VERSION) {
          throw new Error(
            `Données de démo au format ${data.version}, attendu ${DEMO_FORMAT_VERSION}`,
          );
        }
        return new DemoServer(data);
      }),
      shareReplay(1),
    );
    return this.server$;
  }
}
