import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { UNAVAILABLE_MESSAGES } from '../../shared/unavailable/unavailable';
import { LOCAL_PREVIEWS, LocalPreview, LocalPreviewName } from './local-preview';

/** Dans la démo, une page de la version locale qui ne peut pas tourner en ligne : sa raison et une capture. */
@Component({
  selector: 'app-local-preview-page',
  templateUrl: './local-preview.page.html',
  styleUrl: './local-preview.page.scss',
})
export class LocalPreviewPage {
  protected readonly preview: LocalPreview =
    LOCAL_PREVIEWS[inject(ActivatedRoute).snapshot.data['preview'] as LocalPreviewName];
  protected readonly reason = UNAVAILABLE_MESSAGES[this.preview.reason];
}
