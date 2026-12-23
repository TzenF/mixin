import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AudioPlayerService } from '../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../core/audio-player.service.fake';
import { PlayButtonComponent } from './play-button.component';

describe('PlayButtonComponent', () => {
  let player: FakeAudioPlayerService;

  /** Affiche le bouton du morceau t1. */
  async function render(): Promise<ComponentFixture<PlayButtonComponent>> {
    player = new FakeAudioPlayerService();
    TestBed.configureTestingModule({
      imports: [PlayButtonComponent],
      providers: [{ provide: AudioPlayerService, useValue: player }],
    });
    const fixture = TestBed.createComponent(PlayButtonComponent);
    fixture.componentRef.setInput('trackId', 't1');
    fixture.componentRef.setInput('trackTitle', 'Summer');
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  /** Le bouton du composant. */
  function button(fixture: ComponentFixture<PlayButtonComponent>): HTMLButtonElement {
    return (fixture.nativeElement as HTMLElement).querySelector('button')!;
  }

  it('lance la lecture et affiche ⏸ avec la progression', async () => {
    const fixture = await render();
    expect(button(fixture).textContent?.trim()).toBe('▶');
    expect(button(fixture).getAttribute('aria-label')).toBe('Écouter sur YouTube : Summer');

    button(fixture).click();
    player.progress.set(0.5);
    fixture.detectChanges();

    expect(player.calls).toEqual(['toggle:t1']);
    expect(button(fixture).textContent?.trim()).toBe('⏸');
    const bar = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '[data-testid="play-progress"]',
    );
    expect(bar?.style.width).toBe('50%');
  });

  it("n'affiche rien d'autre quand un autre morceau joue", async () => {
    const fixture = await render();
    player.toggle('autre');
    fixture.detectChanges();
    expect(button(fixture).textContent?.trim()).toBe('▶');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="play-progress"]'),
    ).toBeNull();
  });

  it('donne la raison d’un échec, et reste cliquable pour réessayer', async () => {
    const fixture = await render();
    player.error.set({ trackId: 't1', message: 'Pas encore de vidéo', needsLink: true });
    fixture.detectChanges();
    expect(button(fixture).title).toBe('Pas encore de vidéo');
    expect(button(fixture).getAttribute('aria-label')).toBe('Pas encore de vidéo : Summer');

    button(fixture).click();
    fixture.detectChanges();
    expect(player.calls).toEqual(['toggle:t1']);
    expect(button(fixture).title).toBe('Mettre en pause');
  });
});
