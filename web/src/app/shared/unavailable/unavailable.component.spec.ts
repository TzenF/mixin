import { TestBed } from '@angular/core/testing';
import { UnavailableComponent } from './unavailable.component';
import { UNAVAILABLE_MESSAGES } from './unavailable';

describe('UnavailableComponent', () => {
  /** Affiche le bouton pour une raison donnée. */
  async function render() {
    const fixture = TestBed.createComponent(UnavailableComponent);
    fixture.componentRef.setInput('label', 'Exporter vers Spotify');
    fixture.componentRef.setInput('reason', 'spotify');
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  it('montre un bouton grisé qui explique, au clic, pourquoi il manque', async () => {
    const fixture = await render();
    const root = fixture.nativeElement as HTMLElement;
    const button = root.querySelector<HTMLButtonElement>('[data-testid="unavailable"]')!;
    expect(button.textContent?.trim()).toBe('Exporter vers Spotify');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(root.querySelector('[data-testid="unavailable-note"]')).toBeNull();

    button.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="unavailable-note"]')?.textContent?.trim()).toBe(
      UNAVAILABLE_MESSAGES.spotify,
    );
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });
});
