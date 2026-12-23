import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Component } from '@angular/core';
import { App } from './app';
import { AccessService } from './core/access.service';
import { FakeAccessService } from './core/access.service.fake';

import { AudioPlayerService } from './core/audio-player.service';
import { FakeAudioPlayerService } from './core/audio-player.service.fake';

/** Page vide pour les routes de test. */
@Component({ template: '<main>Page</main>' })
class EmptyPage {}

describe('App (menu)', () => {
  let player: FakeAudioPlayerService;

  /** Affiche l'application sur cette URL (sur le site en ligne si `showcase`, dans la démo si `demo`). */
  async function render(url: string, showcase = false, demo = false) {
    player = new FakeAudioPlayerService();
    const access = new FakeAccessService();
    access.showcase.set(showcase);
    access.demo.set(demo);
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
        { provide: AccessService, useValue: access },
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

  it('« Aller au contenu » vient en premier et mène à la page, sans changer d’adresse', async () => {
    const root = await render('/catalog');
    document.body.append(root); // le focus demande un élément dans la page
    const skip = root.querySelector<HTMLAnchorElement>('[data-testid="skip-link"]')!;
    expect(root.querySelector('a, button')).toBe(skip);

    skip.click();
    expect(document.activeElement).toBe(root.querySelector('main'));
    expect(TestBed.inject(Router).url).toBe('/catalog');
  });

  it('garde Explorer en démo : il y mène à un aperçu de la version locale', async () => {
    const root = await render('/', true, true);
    const hrefs = Array.from(root.querySelectorAll('.links a')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/playlists', '/catalog', '/explore']);
  });

  it('en ligne, ne propose aucune page avant la démo : elles seraient vides', async () => {
    const root = await render('/', true);
    expect(root.querySelectorAll('.links a').length).toBe(0);
    expect(root.querySelector('.links')?.classList).toContain('empty');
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

  it('laisse jouer le morceau, vidéo visible, quand on change de page', async () => {
    const root = await render('/catalog');
    player.toggle('t1');
    await TestBed.inject(Router).navigateByUrl('/explore');
    TestBed.tick();

    expect(player.state()).toBe('playing');
    expect(root.querySelector<HTMLElement>('[data-testid="video"]')?.hidden).toBe(false);
  });
});
