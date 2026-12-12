import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrentPlaylistService } from '../../core/current-playlist.service';

/** Rappelle dans quel set vont les boutons « + Ajouter » ; rien à régler : ouvrir un set suffit à en changer. */
@Component({
  selector: 'app-current-playlist-bar',
  imports: [RouterLink],
  templateUrl: './current-playlist-bar.component.html',
  styleUrl: './current-playlist-bar.component.scss',
})
export class CurrentPlaylistBarComponent {
  protected readonly playlist = inject(CurrentPlaylistService);

  constructor() {
    this.playlist.refresh();
  }
}
