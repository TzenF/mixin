import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TrackViewsComponent } from './track-views.component';

/** Page vide pour les routes de test. */
@Component({ template: '' })
class EmptyPage {}

describe('TrackViewsComponent', () => {
  /** Vue signalée comme active à cette adresse. */
  async function activeAt(url: string): Promise<string[]> {
    TestBed.configureTestingModule({
      imports: [TrackViewsComponent],
      providers: [
        provideRouter([
          { path: 'catalog', component: EmptyPage },
          { path: 'catalog/map', component: EmptyPage },
        ]),
      ],
    });
    const fixture = TestBed.createComponent(TrackViewsComponent);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
    const active = (fixture.nativeElement as HTMLElement).querySelectorAll('[aria-current="page"]');
    return Array.from(active).map((a) => a.textContent ?? '');
  }

  it('signale la liste, même filtrée', async () => {
    expect(await activeAt('/catalog?key=8A')).toEqual(['Liste']);
  });

  it('signale la carte seule', async () => {
    expect(await activeAt('/catalog/map')).toEqual(['Carte']);
  });
});
