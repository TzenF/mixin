import { Component, signal } from '@angular/core';
import { CurrentPlaylistBarComponent } from '../../shared/current-playlist-bar/current-playlist-bar.component';
import { HeroComponent } from '../../shared/hero/hero.component';
import { TrackBrowserComponent } from '../../shared/track-browser/track-browser.component';
import { TrackViewsComponent } from '../../shared/track-views/track-views.component';

export { SEARCH_DELAY_MS } from '../../shared/track-browser/track-browser.component';

/** Page « Morceaux », vue liste : mes morceaux (ou tous), filtrés et triés, avec BPM et tonalité. */
@Component({
  selector: 'app-catalog-page',
  imports: [CurrentPlaylistBarComponent, HeroComponent, TrackBrowserComponent, TrackViewsComponent],
  templateUrl: './catalog.page.html',
  styleUrl: './catalog.page.scss',
})
export class CatalogPage {
  /** Tonalités des morceaux affichés (couleurs du disque). */
  protected readonly keys = signal<(string | null)[]>([]);
}
