import { Component } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';

/** Page exacte, quels que soient les filtres dans l'URL. */
const SAME_PAGE: IsActiveMatchOptions = {
  paths: 'exact',
  queryParams: 'ignored',
  fragment: 'ignored',
  matrixParams: 'ignored',
};

/** Les deux vues de « Morceaux » : la liste filtrable et la carte (tonalités, BPM). */
@Component({
  selector: 'app-track-views',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './track-views.component.html',
  styleUrl: './track-views.component.scss',
})
export class TrackViewsComponent {
  protected readonly samePage = SAME_PAGE;
  protected readonly views = [
    { path: '/catalog', label: 'Liste', testId: 'view-list' },
    { path: '/catalog/map', label: 'Carte', testId: 'view-map' },
  ];
}
