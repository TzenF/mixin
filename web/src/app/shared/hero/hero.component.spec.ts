import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HeroComponent } from './hero.component';

/** Page de test qui place un titre dans l'en-tête. */
@Component({
  imports: [HeroComponent],
  template: `<app-hero [keys]="['6A', '7A']" [spinning]="true" [compactTitle]="title()"
    ><h1>Mon set</h1></app-hero
  >`,
})
class HostComponent {
  readonly title = signal<string | null>('Mon set');
}

/** Faux IntersectionObserver : garde le rappel pour simuler le défilement. */
class FakeIntersectionObserver {
  static last: FakeIntersectionObserver | null = null;
  constructor(readonly callback: (entries: Partial<IntersectionObserverEntry>[]) => void) {
    FakeIntersectionObserver.last = this;
  }
  /** Ne fait rien : le test appelle le rappel lui-même. */
  observe(): void {}
  private connected = true;
  /** Plus aucun rappel après la déconnexion, comme le vrai. */
  disconnect(): void {
    this.connected = false;
  }
  /** Simule l'en-tête visible ou passé au-dessus du haut de l'écran. */
  scroll(visible: boolean): void {
    if (!this.connected) {
      return;
    }
    this.callback([
      {
        isIntersecting: visible,
        boundingClientRect: { top: visible ? 10 : -200 } as DOMRectReadOnly,
      },
    ]);
  }
}

describe('HeroComponent', () => {
  beforeEach(() => vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver));
  afterEach(() => vi.unstubAllGlobals());

  /** Affiche la page de test. */
  function render() {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('affiche le contenu de la page et le disque de ses tonalités', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.body h1')?.textContent).toBe('Mon set');
    expect(el.querySelector('[data-testid="hero-disc"]')).not.toBeNull();
  });

  it('montre la barre fine, avec le titre et le disque qui tourne, une fois l’en-tête sorti de l’écran', () => {
    const fixture = render();
    const el = fixture.nativeElement as HTMLElement;
    const bar = () => el.querySelector('[data-testid="hero-compact"]');
    expect(bar()).toBeNull();

    FakeIntersectionObserver.last!.scroll(false);
    fixture.detectChanges();
    expect(bar()?.textContent).toContain('Mon set');
    expect(bar()?.querySelector('app-iris-disc')?.classList.contains('spinning')).toBe(true);

    FakeIntersectionObserver.last!.scroll(true);
    fixture.detectChanges();
    expect(bar()).toBeNull();
  });

  it('sans titre, pas de barre fine', () => {
    const fixture = render();
    fixture.componentInstance.title.set(null);
    fixture.detectChanges();
    FakeIntersectionObserver.last!.scroll(false);
    fixture.detectChanges();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="hero-compact"]'),
    ).toBeNull();
  });
});
