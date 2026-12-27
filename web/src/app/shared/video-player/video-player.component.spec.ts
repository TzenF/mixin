import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AudioPlayerService } from '../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../core/audio-player.service.fake';
import { VideoPlayerComponent } from './video-player.component';
import { AccessService } from '../../core/access.service';
import { FakeAccessService } from '../../core/access.service.fake';

describe('VideoPlayerComponent', () => {
  let player: FakeAudioPlayerService;
  let http: HttpTestingController;
  let fixture: ComponentFixture<VideoPlayerComponent>;
  let access: FakeAccessService;

  beforeEach(() => {
    player = new FakeAudioPlayerService();
    access = new FakeAccessService();
    TestBed.configureTestingModule({
      imports: [VideoPlayerComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AudioPlayerService, useValue: player },
        { provide: AccessService, useValue: access },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(VideoPlayerComponent);
    fixture.detectChanges();
  });

  /** Élément portant ce data-testid, ou null. */
  function byId<T extends HTMLElement>(id: string): T | null {
    return (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${id}"]`);
  }

  /** Répond à la demande du titre du morceau a. */
  function flushTrack(): void {
    http.expectOne('/api/tracks/a').flush({ id: 'a', title: 'Shine & Go', artists: ['Spektrem'] });
    fixture.detectChanges();
  }

  /** Signale que le morceau a n'a pas de vidéo. */
  function missingVideo(): void {
    player.error.set({ trackId: 'a', message: 'Pas encore de vidéo', needsLink: true });
    fixture.detectChanges();
    flushTrack();
  }

  /** Colle ce lien et valide. */
  function paste(link: string): void {
    byId<HTMLInputElement>('video-link')!.value = link;
    byId('video-form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  it('reste caché sans morceau, montre le titre pendant l’écoute, et se ferme', () => {
    expect(byId('video')!.hidden).toBe(true);
    player.toggle('a');
    fixture.detectChanges();
    flushTrack();
    expect(byId('video')!.hidden).toBe(false);
    expect(byId('video-title')!.textContent).toContain('Shine & Go');
    expect(byId('video-form')).toBeNull();

    byId('video-close')!.click();
    fixture.detectChanges();
    expect(player.state()).toBe('idle');
    expect(byId('video')!.hidden).toBe(true);
  });

  it('demande un lien quand il n’y a pas de vidéo, puis la joue', () => {
    missingVideo();
    expect(byId('video')!.hidden).toBe(false);
    expect(byId('video-frame')!.hidden).toBe(true);
    expect(byId('video-error')!.textContent).toContain('Pas encore de vidéo');
    expect(byId<HTMLAnchorElement>('video-search')!.href).toContain(
      'search_query=Spektrem%20Shine%20%26%20Go',
    );

    paste('  https://youtu.be/n4tK7LYFxI0 ');
    const request = http.expectOne('/api/tracks/a/video');
    expect([request.request.method, request.request.body]).toEqual([
      'PUT',
      { link: 'https://youtu.be/n4tK7LYFxI0' },
    ]);
    request.flush({ video_id: 'n4tK7LYFxI0', origin: 'manual' });
    fixture.detectChanges();
    expect(player.calls).toEqual(['play:a:n4tK7LYFxI0']);
    expect(byId('video-form')).toBeNull();
    expect(byId('video-frame')!.hidden).toBe(false);
  });

  it('en démo, ne propose ni de changer la vidéo ni de coller un lien', () => {
    access.demo.set(true);
    player.toggle('a');
    fixture.detectChanges();
    flushTrack();
    expect(byId('video-change')).toBeNull();

    player.error.set({ trackId: 'a', message: 'Pas encore de vidéo', needsLink: true });
    fixture.detectChanges();
    expect(byId('video-error')!.textContent).toContain('Pas encore de vidéo');
    expect(byId('video-form')).toBeNull();
  });

  it('explique un lien refusé et laisse réessayer', () => {
    missingVideo();
    paste('https://www.deezer.com/fr/track/1');
    http
      .expectOne('/api/tracks/a/video')
      .flush({ detail: 'Ce lien n’est pas YouTube' }, { status: 422, statusText: 'Invalide' });
    fixture.detectChanges();
    expect(byId('video-link-error')!.textContent).toContain('n’est pas YouTube');
    expect(player.calls).toEqual([]);

    paste('   '); // vide : rien n'est envoyé
    http.expectNone('/api/tracks/a/video');
  });

  it('change la vidéo pendant l’écoute ; un autre morceau referme le champ', () => {
    player.toggle('a');
    fixture.detectChanges();
    flushTrack();
    byId('video-change')!.click();
    fixture.detectChanges();
    expect(byId('video-form')).not.toBeNull();
    expect(byId('video-frame')!.hidden).toBe(false); // elle continue de jouer, visible

    player.toggle('b');
    fixture.detectChanges();
    expect(byId('video-form')).toBeNull();
  });

  it('un lien enregistré après avoir changé de morceau ne coupe pas le nouveau', () => {
    missingVideo();
    paste('https://youtu.be/n4tK7LYFxI0');
    player.toggle('b');
    fixture.detectChanges();
    http.expectOne('/api/tracks/a/video').flush({ video_id: 'n4tK7LYFxI0', origin: 'manual' });
    expect(player.current()).toBe('b');
  });

  it('demande un clic quand le navigateur refuse de lancer le son', () => {
    player.toggle('a');
    player.needsClick.set(true);
    fixture.detectChanges();
    expect(byId('video-blocked')!.textContent).toContain('reclique sur ▶');
    expect(byId('video-slow')).toBeNull();
  });

  it('propose de cliquer sur la vidéo si rien ne démarre', () => {
    player.toggle('a');
    player.slow.set(true);
    fixture.detectChanges();
    expect(byId('video-slow')!.textContent).toContain('clique sur la vidéo');
  });
});
