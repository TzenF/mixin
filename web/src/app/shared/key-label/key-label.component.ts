import { Component, computed, input } from '@angular/core';
import { keyTextColor } from '../iris';

/** Tonalité Camelot écrite dans sa couleur, la même que sur les disques ; « — » si elle est inconnue. */
@Component({
  selector: 'app-key-label',
  template: `{{ key() ?? '—' }}`,
  styleUrl: './key-label.component.scss',
  host: { '[style.color]': 'color()' },
})
export class KeyLabelComponent {
  readonly key = input.required<string | null>();

  protected readonly color = computed(() => keyTextColor(this.key()));
}
