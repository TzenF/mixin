import { TestBed } from '@angular/core/testing';
import { AudioPlayerService } from '../../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../../core/audio-player.service.fake';
import { PickRowComponent } from './pick-row.component';

describe('PickRowComponent', () => {
  it('montre le morceau, ses remarques, et s’il est déjà dans le set', () => {
    TestBed.configureTestingModule({
      imports: [PickRowComponent],
      providers: [{ provide: AudioPlayerService, useValue: new FakeAudioPlayerService() }],
    });
    const fixture = TestBed.createComponent(PickRowComponent);
    fixture.componentRef.setInput('track', {
      id: 't',
      title: 'Losing It',
      artists: ['FISHER'],
      bpm: null,
      camelot: null,
      noPreview: true,
    });
    fixture.componentRef.setInput('inSet', true);
    fixture.componentRef.setInput('notes', ['Avant : même tonalité']);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('Losing It');
    expect(root.textContent).toContain('— BPM');
    expect(root.textContent).toContain('déjà dans le set');
    expect(root.textContent).toContain('Avant : même tonalité');
    expect(root.querySelector<HTMLButtonElement>('[data-testid="play"]')?.disabled).toBe(true);
  });
});
