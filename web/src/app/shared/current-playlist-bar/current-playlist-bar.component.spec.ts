import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import { FakeCurrentPlaylistService } from '../../core/current-playlist.service.fake';
import { CurrentPlaylistBarComponent } from './current-playlist-bar.component';

describe('CurrentPlaylistBarComponent', () => {
  let playlist: FakeCurrentPlaylistService;

  /** Affiche la ligne. */
  function render(): ComponentFixture<CurrentPlaylistBarComponent> {
    playlist = new FakeCurrentPlaylistService();
    TestBed.configureTestingModule({
      imports: [CurrentPlaylistBarComponent],
      providers: [provideRouter([]), { provide: CurrentPlaylistService, useValue: playlist }],
    });
    const fixture = TestBed.createComponent(CurrentPlaylistBarComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('nomme le set où vont les morceaux ajoutés, avec un lien pour y aller', () => {
    const fixture = render();
    expect(playlist.refreshCount).toBe(1);
    playlist.select('current');
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Tu ajoutes à Set en cours');
    expect(root.querySelector('a')?.getAttribute('href')).toBe('/playlists/current');
  });

  it('sans aucun set, propose d’en créer un', () => {
    const fixture = render();
    playlist.sets.set([]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="no-set"] a')?.getAttribute('href')).toBe('/playlists');
  });
});
