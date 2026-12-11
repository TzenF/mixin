import { ComponentFixture, TestBed } from '@angular/core/testing';
import { VinylComponent } from './vinyl.component';

describe('VinylComponent', () => {
  /** Affiche le vinyle, qui tourne ou non. */
  function render(spinning: boolean): ComponentFixture<VinylComponent> {
    const fixture = TestBed.createComponent(VinylComponent);
    fixture.componentRef.setInput('spinning', spinning);
    fixture.detectChanges();
    return fixture;
  }

  /** Élément hôte du composant. */
  function host(fixture: ComponentFixture<VinylComponent>): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  it('est immobile par défaut et caché des lecteurs d’écran', () => {
    const fixture = render(false);
    expect(host(fixture).classList.contains('spinning')).toBe(false);
    expect(host(fixture).getAttribute('aria-hidden')).toBe('true');
    expect(host(fixture).querySelectorAll('.groove').length).toBe(6);
  });

  it('tourne quand un extrait joue', () => {
    const fixture = render(true);
    expect(host(fixture).classList.contains('spinning')).toBe(true);
  });
});
