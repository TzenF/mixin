import { TestBed } from '@angular/core/testing';
import { AccessService } from './access.service';
import { FakeAccessService } from './access.service.fake';
import { limitedOnly } from './limited.guard';

/** Le garde ne lit ni la route ni l'adresse : des arguments vides suffisent. */
const NO_ARGUMENTS = [{}, []] as unknown as Parameters<typeof limitedOnly>;

describe('limitedOnly', () => {
  it('ne laisse passer que dans la démo', () => {
    const access = new FakeAccessService();
    TestBed.configureTestingModule({ providers: [{ provide: AccessService, useValue: access }] });
    const ask = () => TestBed.runInInjectionContext(() => limitedOnly(...NO_ARGUMENTS));
    expect(ask()).toBe(false);
    access.demo.set(true);
    expect(ask()).toBe(true);
  });
});
