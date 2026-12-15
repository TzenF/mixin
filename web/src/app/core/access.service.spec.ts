import { TestBed } from '@angular/core/testing';
import { DemoSession } from '../demo/demo-session';
import { AccessService } from './access.service';

describe('AccessService', () => {
  afterEach(() => sessionStorage.clear());

  it('est complet en local, hors de la démo', () => {
    const access = TestBed.inject(AccessService);

    expect(access.showcase()).toBe(false);
    expect(access.limited()).toBe(false);
  });

  it('est réduit dès que l’onglet entre dans la démo', () => {
    const access = TestBed.inject(AccessService);
    TestBed.inject(DemoSession).start();

    expect(access.demo()).toBe(true);
    expect(access.limited()).toBe(true);
  });
});
