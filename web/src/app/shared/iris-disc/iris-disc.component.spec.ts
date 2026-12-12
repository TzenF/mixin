import { TestBed } from '@angular/core/testing';
import { IrisDiscComponent } from './iris-disc.component';

describe('IrisDiscComponent', () => {
  it('tourne les couleurs du set sans les annoncer aux lecteurs d’écran', () => {
    const fixture = TestBed.createComponent(IrisDiscComponent);
    fixture.componentRef.setInput('keys', ['8A', null]);
    fixture.componentRef.setInput('turn', -92);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.getAttribute('aria-hidden')).toBe('true');
    const colors = root.querySelector<HTMLElement>('.colors')!;
    expect(colors.style.getPropertyValue('--turn')).toBe('-92deg');
  });
});
