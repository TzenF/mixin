import { Component, computed, input, signal } from '@angular/core';
import { UNAVAILABLE_MESSAGES, UnavailableReason } from './unavailable';

let nextId = 0;

/** Bouton grisé d'une fonction absente de la démo : un clic affiche pourquoi, sans rien faire d'autre. */
@Component({
  selector: 'app-unavailable',
  templateUrl: './unavailable.component.html',
  styleUrl: './unavailable.component.scss',
})
export class UnavailableComponent {
  readonly label = input.required<string>();
  readonly reason = input.required<UnavailableReason>();
  readonly small = input(false);
  protected readonly open = signal(false);
  protected readonly noteId = `unavailable-${++nextId}`;
  /** Raison affichée sous le bouton. */
  protected readonly message = computed(() => UNAVAILABLE_MESSAGES[this.reason()]);
}
