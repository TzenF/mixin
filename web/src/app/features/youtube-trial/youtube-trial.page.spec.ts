import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DEMO_ITEMS } from './demo-set';
import { YOUTUBE_API, YouTubeApi, YouTubePlayerOptions } from './youtube-player.service';
import { YoutubeTrialPage } from './youtube-trial.page';

const [FIRST, SECOND] = DEMO_ITEMS.map((i) => i.track.id);

/** Faux lecteur YouTube : note les ordres reçus ; le test annonce lui-même les états. */
class FakeYouTubePlayer {
  static last: FakeYouTubePlayer;
  readonly calls: string[] = [];

  constructor(
    _element: HTMLElement,
    readonly options: YouTubePlayerOptions,
  ) {
    FakeYouTubePlayer.last = this;
    queueMicrotask(() => options.events.onReady());
  }

  /** Annonce un état, comme YouTube (0 fini, 1 lecture, 2 pause). */
  emit(data: number): void {
    this.options.events.onStateChange({ data });
  }
  loadVideoById(id: string): void {
    this.calls.push(`load:${id}`);
  }
  playVideo(): void {
    this.calls.push('play');
  }
  pauseVideo(): void {
    this.calls.push('pause');
  }
  stopVideo(): void {
    this.calls.push('stop');
  }
  destroy(): void {
    this.calls.push('destroy');
  }
  getCurrentTime(): number {
    return 50;
  }
  getDuration(): number {
    return 200;
  }
}

describe('YoutubeTrialPage', () => {
  /** Affiche la page, avec un faux YouTube (ou celui donné). */
  async function render(
    api: () => Promise<YouTubeApi> = () => Promise.resolve({ Player: FakeYouTubePlayer }),
  ): Promise<ComponentFixture<YoutubeTrialPage>> {
    TestBed.configureTestingModule({
      imports: [YoutubeTrialPage],
      providers: [provideHttpClient(), { provide: YOUTUBE_API, useValue: api }],
    });
    const fixture = TestBed.createComponent(YoutubeTrialPage);
    await fixture.whenStable();
    return fixture;
  }

  /** Tous les éléments portant ce data-testid. */
  function all(fixture: ComponentFixture<YoutubeTrialPage>, id: string): HTMLElement[] {
    return [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        `[data-testid="${id}"]`,
      ),
    ];
  }

  /** Clique sur ▶ du morceau à cette place, et laisse le lecteur se préparer. */
  async function play(fixture: ComponentFixture<YoutubeTrialPage>, place: number): Promise<void> {
    all(fixture, 'play')[place].click();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
  }

  it('ne demande rien à YouTube avant la première écoute', async () => {
    const api = vi.fn();
    const fixture = await render(api);
    expect(api).not.toHaveBeenCalled();
    expect(all(fixture, 'video')[0].hidden).toBe(true);
  });

  it('montre la vidéo, et les animations suivent lecture et pause', async () => {
    const fixture = await render();
    await play(fixture, 0);
    const player = FakeYouTubePlayer.last;
    expect(player.calls).toEqual([`load:${FIRST}`]);
    expect(all(fixture, 'video')[0].hidden).toBe(false);
    expect(all(fixture, 'equalizer').length).toBe(0); // pas encore de son

    player.emit(1);
    fixture.detectChanges();
    expect(all(fixture, 'equalizer').length).toBe(1);
    expect(all(fixture, 'transition')[0].classList).toContain('playing');

    player.emit(2); // pause faite dans la vidéo elle-même
    fixture.detectChanges();
    expect(all(fixture, 'equalizer').length).toBe(0);
    expect(all(fixture, 'video')[0].hidden).toBe(false);

    await play(fixture, 0);
    expect(player.calls.at(-1)).toBe('play');
  });

  it('change de vidéo en gardant le même lecteur', async () => {
    const fixture = await render();
    await play(fixture, 0);
    const player = FakeYouTubePlayer.last;
    await play(fixture, 1);
    expect(FakeYouTubePlayer.last).toBe(player);
    expect(player.calls.at(-1)).toBe(`load:${SECOND}`);
  });

  it('fermer arrête la vidéo et la cache', async () => {
    const fixture = await render();
    await play(fixture, 0);
    FakeYouTubePlayer.last.emit(1);
    all(fixture, 'video-close')[0].click();
    fixture.detectChanges();
    expect(FakeYouTubePlayer.last.calls.at(-1)).toBe('stop');
    expect(all(fixture, 'video')[0].hidden).toBe(true);
  });

  it('explique qu’une vidéo est bloquée hors de YouTube', async () => {
    const fixture = await render();
    await play(fixture, 0);
    FakeYouTubePlayer.last.options.events.onError({ data: 150 });
    fixture.detectChanges();
    expect(all(fixture, 'video-error')[0].textContent).toContain('refuse la lecture');
    expect((all(fixture, 'play')[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it('explique que le lecteur n’a pas pu se charger', async () => {
    const fixture = await render(() => Promise.reject(new Error('bloqué')));
    await play(fixture, 0);
    expect(all(fixture, 'video-error')[0].textContent).toContain("n'a pas pu se charger");
  });
});
