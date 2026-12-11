import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HeroComponent } from './hero.component';

/** Page de test qui place un titre dans l'en-tête. */
@Component({
  imports: [HeroComponent],
  template: `<app-hero [spinning]="true"><h1>Mon set</h1></app-hero>`,
})
class HostComponent {}

describe('HeroComponent', () => {
  it('affiche le contenu de la page à côté du vinyle, qui tourne', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.body h1')?.textContent).toBe('Mon set');
    expect(el.querySelector('app-vinyl')?.classList.contains('spinning')).toBe(true);
  });
});
