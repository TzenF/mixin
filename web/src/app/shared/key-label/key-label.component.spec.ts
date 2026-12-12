import { TestBed } from '@angular/core/testing';
import { KeyLabelComponent } from './key-label.component';

describe('KeyLabelComponent', () => {
  /** Affiche cette tonalité. */
  function render(key: string | null): HTMLElement {
    const fixture = TestBed.createComponent(KeyLabelComponent);
    fixture.componentRef.setInput('key', key);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('écrit la tonalité dans sa couleur : deux tonalités éloignées se distinguent', () => {
    const a = render('6A');
    const b = render('12A');
    expect(a.textContent).toBe('6A');
    expect(a.style.color).not.toBe('');
    expect(a.style.color).not.toBe(b.style.color);
  });

  it('montre un tiret sans couleur pour un morceau pas analysé', () => {
    const el = render(null);
    expect(el.textContent).toBe('—');
    expect(el.style.color).toBe('');
  });
});
