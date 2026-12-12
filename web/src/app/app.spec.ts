import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { App } from './app';
import { AudioPlayerService } from './core/audio-player.service';
import { FakeAudioPlayerService } from './core/audio-player.service.fake';

/** Page vide pour les routes de test. */
@Component({ template: '' })
class EmptyPage {}

describe('App (menu)', () => {
  let player: FakeAudioPlayerService;

  /** Affiche l'application sur cette URL. */
  async function render(url: string) {
    player = new FakeAudioPlayerService();
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          ['', 'catalog', 'catalog/map', 'explore', 'playlists'].map((path) => ({
            path,
            component: EmptyPage,
          })),
        ),
        { provide: AudioPlayerService, useValue: player },
      ],
    });
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('propose l’accueil, les trois pages et le menu du compte', async () => {
    const root = await render('/');
    const hrefs = Array.from(root.querySelectorAll('.brand, .links a')).map((a) =>
      a.getAttribute('href'),
    );
    expect(hrefs).toEqual(['/', '/playlists', '/catalog', '/explore']);
    expect(root.querySelector('[data-testid="account"]')).not.toBeNull();
  });

  it("glisse la pastille d'une page à l'autre, sans glisser à son apparition", async () => {
    const root = await render('/');
    const pill = () => root.querySelector('[data-testid="nav-pill"]')!;
    const settle = async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      TestBed.tick();
    };
    expect(pill().classList).not.toContain('visible');

    await TestBed.inject(Router).navigateByUrl('/catalog');
    await settle();
    expect(pill().classList).toContain('visible');
    expect(pill().classList).not.toContain('slide');

    await TestBed.inject(Router).navigateByUrl('/explore');
    await settle();
    expect(pill().classList).toContain('slide');

    await TestBed.inject(Router).navigateByUrl('/');
    await settle();
    expect(pill().classList).not.toContain('visible');
  });

  it('signale la page active', async () => {
    const root = await render('/playlists');
    expect(root.querySelector('[data-testid="nav-playlists"]')?.getAttribute('aria-current')).toBe(
      'page',
    );
    expect(
      root.querySelector('[data-testid="nav-catalog"]')?.getAttribute('aria-current'),
    ).toBeNull();
  });

  it('garde « Morceaux » actif sur la carte', async () => {
    const root = await render('/catalog/map');
    expect(root.querySelector('[data-testid="nav-catalog"]')?.classList).toContain('active');
  });

  it('coupe le son quand on change de page', async () => {
    await render('/catalog');
    player.toggle('t1');
    await TestBed.inject(Router).navigateByUrl('/explore');

    expect(player.state()).toBe('idle');
  });

  it('laisse jouer le son quand seuls les paramètres de l’URL changent', async () => {
    await render('/explore?source=a');
    player.toggle('t1');
    await TestBed.inject(Router).navigateByUrl('/explore?source=b');

    expect(player.state()).toBe('playing');
  });
});
