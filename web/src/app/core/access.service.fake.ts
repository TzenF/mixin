import { computed, signal } from '@angular/core';

/** Faux AccessService pour les tests : mode et démo réglés à la main. */
export class FakeAccessService {
  readonly showcase = signal(false);
  readonly demo = signal(false);
  readonly limited = computed(() => this.showcase() || this.demo());
}
