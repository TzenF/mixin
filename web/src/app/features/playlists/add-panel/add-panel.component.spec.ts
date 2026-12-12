import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CatalogTrack, Suggestion } from '../../../core/api/catalog.service';
import { PlaylistItem } from '../../../core/api/playlist.service';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../../core/audio-player.service.fake';
import { AddPanelComponent } from './add-panel.component';

/** Morceau de test ; sans BPM, il n'est pas analysé. */
function track(id: string, bpm: number | null): CatalogTrack {
  return {
    id,
    title: `Morceau ${id}`,
    artists: ['FISHER'],
    bpm,
    camelot: bpm === null ? null : '6A',
    bpm_source: null,
    key_source: null,
    key_confidence: null,
    analysis_status: bpm === null ? 'pending' : 'done',
    favorite: false,
    mine: true,
  };
}

/** Élément du set (`item_id` = place à partir de 1). */
function item(id: number, bpm: number | null): PlaylistItem {
  return {
    item_id: id,
    position: id - 1,
    track: track(`t${id}`, bpm),
    transition_to_next: null,
    my_rating: null,
  };
}

const SUGGESTION: Suggestion = {
  track_id: 's1',
  title: 'Suite',
  artists: ['FISHER'],
  bpm: 101,
  camelot: '7A',
  key_move: 'adjacent',
  half_double: false,
  bpm_diff_pct: 1,
  score: 0.9,
  favorite: false,
  my_rating: null,
};

describe('AddPanelComponent', () => {
  let http: HttpTestingController;

  /** Affiche le panneau pour ajouter après cet élément du set. */
  function render(
    items: PlaylistItem[],
    after: number | null,
  ): ComponentFixture<AddPanelComponent> {
    TestBed.configureTestingModule({
      imports: [AddPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AudioPlayerService, useValue: new FakeAudioPlayerService() },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AddPanelComponent);
    fixture.componentRef.setInput('playlistId', 'set');
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('after', after);
    fixture.detectChanges();
    return fixture;
  }

  /** Éléments portant ce data-testid. */
  function all(fixture: ComponentFixture<AddPanelComponent>, id: string): HTMLElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`),
    );
  }

  /** La recherche du catalogue en cours. */
  function search(): ReturnType<HttpTestingController['expectOne']> {
    return http.expectOne((r) => r.url === '/api/tracks');
  }

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('en fin de set : propose ce qui s’enchaîne après le dernier, et l’ajoute en fin', () => {
    const fixture = render([item(1, 100), item(2, 100)], 2);
    const inserted = vi.fn();
    fixture.componentInstance.inserted.subscribe(inserted);
    expect(all(fixture, 'panel-place')[0].textContent).toContain('en fin de set');
    http.expectOne((r) => r.url === '/api/tracks/t2/suggestions').flush([SUGGESTION]);
    fixture.detectChanges();
    expect(all(fixture, 'pick')[0].textContent).toContain('Tonalité voisine, écart de tempo 1,0 %');

    all(fixture, 'insert-pick')[0].click();
    const req = http.expectOne('/api/playlists/set/items');
    expect(req.request.body).toEqual({ track_id: 's1', position: 2 });
    req.flush({ item_id: 7, position: 2 });
    expect(inserted).toHaveBeenCalledExactlyOnceWith(7);
  });

  it('en ouverture : cherche dans mes morceaux, au BPM du premier', () => {
    const fixture = render([item(1, 100)], null);
    expect((all(fixture, 'source-fits')[0] as HTMLButtonElement).disabled).toBe(true);
    const req = search();
    expect(['scope', 'bpm_min', 'bpm_max'].map((p) => req.request.params.get(p))).toEqual([
      'mine',
      '94',
      '106',
    ]);
    req.flush({ total: 40, items: [track('t1', 100), track('x', 101)] });
    fixture.detectChanges();
    const picks = all(fixture, 'pick').map((p) => p.textContent?.includes('déjà dans le set'));
    expect(picks).toEqual([true, false]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('2 montrés sur 40');
  });

  it('découvertes : morceaux pas à moi ; un titre tapé lève la limite de BPM', () => {
    vi.useFakeTimers();
    const fixture = render([], null); // set vide : pas de BPM de référence
    search().flush({ total: 0, items: [] });
    fixture.componentRef.setInput('items', [item(1, 100)]);
    all(fixture, 'source-new')[0].click();
    fixture.detectChanges();
    expect(search().request.params.get('scope')).toBe('new');

    const input = all(fixture, 'panel-search')[0] as HTMLInputElement;
    input.value = ' losing ';
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    const params = search().request.params;
    expect([params.get('q'), params.get('bpm_min')]).toEqual(['losing', null]);
  });

  it('dit pourquoi l’ajout a échoué, et se ferme avec Échap', () => {
    const fixture = render([item(1, null)], 1);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    search().flush({ total: 1, items: [track('x', 101)] });
    fixture.detectChanges();
    all(fixture, 'insert-pick')[0].click();
    http
      .expectOne('/api/playlists/set/items')
      .flush({ detail: 'Morceau inconnu' }, { status: 404, statusText: '' });
    fixture.detectChanges();
    expect(all(fixture, 'insert-error')[0].textContent).toContain('Morceau inconnu');

    all(fixture, 'panel-place')[0].dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    expect(closed).toHaveBeenCalled();
  });
});
