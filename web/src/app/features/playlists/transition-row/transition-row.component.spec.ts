import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../../core/audio-player.service.fake';
import { TransitionRowComponent } from './transition-row.component';

describe('TransitionRowComponent', () => {
  it('montre l’enchaînement, et coule pendant que le morceau d’avant joue', () => {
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

    player.toggle('a');
    fixture.detectChanges();
    expect(row.classList).toContain('playing');

    player.toggle('b');
    fixture.detectChanges();
    expect(row.classList).not.toContain('playing');
  });
});
