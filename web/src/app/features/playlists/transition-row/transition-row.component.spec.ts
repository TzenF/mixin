import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../../core/audio-player.service.fake';
import { TransitionRowComponent } from './transition-row.component';

describe('TransitionRowComponent', () => {
  it('montre l’enchaînement, coule pendant l’écoute, et n’offre les notes qu’après', async () => {
    const player = new FakeAudioPlayerService();
    TestBed.configureTestingModule({
      imports: [TransitionRowComponent],
      providers: [provideHttpClient(), { provide: AudioPlayerService, useValue: player }],
    });
    const fixture = TestBed.createComponent(TransitionRowComponent);
    fixture.componentRef.setInput('fromId', 'a');
    fixture.componentRef.setInput('toId', 'b');
    fixture.componentRef.setInput('transition', { kind: 'warn', text: '⚠ tempo +8,0 %' });
    fixture.detectChanges();

    const row = (fixture.nativeElement as HTMLElement).querySelector('p')!;
    expect(row.textContent).toContain('⚠ tempo +8,0 %');
    expect(row.classList).toContain('warn');
    expect(row.querySelector('[data-testid="rate-1"]')).toBeNull();

    player.toggleTransition('a', 'b');
    fixture.detectChanges();
    expect(row.classList).toContain('playing');

    player.stop();
    player.lastFinished.set({ fromId: 'a', toId: 'b' });
    await fixture.whenStable();
    expect(row.classList).not.toContain('playing');
    expect(row.querySelector('[data-testid="rate-1"]')).not.toBeNull();
  });
});
