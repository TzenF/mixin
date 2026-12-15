import { computed, signal } from '@angular/core';

/** Faux AccessService pour les tests : mode et démo réglés à la main, sans requête. */
export class FakeAccessService {
  readonly showcase = signal(false);
  readonly demo = signal(false);
  readonly limited = computed(() => this.showcase() || this.demo());

  /** Ne fait rien : les tests règlent les signaux eux-mêmes. */
  load(): void {}
}
