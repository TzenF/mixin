import { TestBed } from '@angular/core/testing';
import { EqualizerComponent } from './equalizer.component';

describe('EqualizerComponent', () => {
  it('dessine trois barres, cachées aux lecteurs d’écran', () => {
    const fixture = TestBed.createComponent(EqualizerComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('span').length).toBe(3);
    expect(host.getAttribute('aria-hidden')).toBe('true');
  });
});
