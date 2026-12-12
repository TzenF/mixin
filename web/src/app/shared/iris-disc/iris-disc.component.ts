import { Component, computed, input } from '@angular/core';
import { irisGradient } from '../iris';

/** Disque irisé d'un set : la couleur de chaque tonalité à sa place, sous un reflet fixe. Décor, sans texte. */
@Component({
  selector: 'app-iris-disc',
  templateUrl: './iris-disc.component.html',
  styleUrl: './iris-disc.component.scss',
  host: { 'aria-hidden': 'true' },
})
export class IrisDiscComponent {
  /** Tonalités du set, dans l'ordre (null : morceau pas analysé). */
  readonly keys = input.required<(string | null)[]>();
  /** Rotation du disque (degrés) ; le reflet, lui, ne bouge pas. */
  readonly turn = input(0);

  protected readonly gradient = computed(() => irisGradient(this.keys()));
}
