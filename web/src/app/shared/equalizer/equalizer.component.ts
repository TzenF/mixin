import { Component } from '@angular/core';

/** Trois petites barres qui dansent à côté du titre de ce qui joue (purement décoratif). */
@Component({
  selector: 'app-equalizer',
  template: '<span></span><span></span><span></span>',
  styleUrl: './equalizer.component.scss',
  host: { 'aria-hidden': 'true', 'data-testid': 'equalizer' },
})
export class EqualizerComponent {}
