import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CdkDropList } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { CatalogTrack } from '../../core/api/catalog.service';
import { PlaylistDetail, PlaylistItem, Transition } from '../../core/api/playlist.service';
import { describeTransition } from '../../shared/key-moves';
import { PlaylistDetailPage } from './playlist-detail.page';
import { AccessService } from '../../core/access.service';
import { FakeAccessService } from '../../core/access.service.fake';
import { PlaylistCurveComponent } from './playlist-curve/playlist-curve.component';
import { CurrentPlaylistService } from '../../core/current-playlist.service';
import { FakeCurrentPlaylistService } from '../../core/current-playlist.service.fake';
import { AudioPlayerService } from '../../core/audio-player.service';
import { FakeAudioPlayerService } from '../../core/audio-player.service.fake';
import { FileDownloadService } from '../../core/file-download.service';

const TRACK: CatalogTrack = {
  id: 't1',
  title: 'Losing It',
  artists: ['FISHER'],
  bpm: 124,
  camelot: '6A',
  bpm_source: 'essentia',
  key_source: 'essentia',
  key_confidence: 0.6,
  analysis_status: 'done',
  favorite: false,
  mine: true,
};
const GOOD: Transition = {
  key_move: 'adjacent',
  key_distance: 1,
  half_double: false,
  bpm_diff: 0.008,
  bpm_change: 0.8,
  tempo_ok: true,
  same_mode: true,
  compatible: true,
};
const TOO_FAST: Transition = {
  ...GOOD,
  key_move: 'same',
  key_distance: 0,
  bpm_change: 8,
  tempo_ok: false,
  compatible: false,
};

/** Playlist de trois morceaux : un bon enchaînement, puis un ⚠. */
const PLAYLIST: PlaylistDetail = {
  id: 'set',
  name: 'Set du samedi',
  source_provider: null,
  track_count: 3,
  updated_at: '2026-10-16T14:00:00Z',
  slot_minutes: null,
  played_percent: 100,
  spotify_export: null,
  undo: null,
  items: [
    { item_id: 1, position: 0, track: TRACK, transition_to_next: GOOD, my_rating: null },
    {
      item_id: 2,
      position: 1,
      track: { ...TRACK, id: 't2', title: 'Rock That Body' },
      transition_to_next: TOO_FAST,
      my_rating: null,
    },
    {
      item_id: 3,
      position: 2,
      track: { ...TRACK, id: 't3', title: 'Trop rapide', bpm: 135 },
      transition_to_next: null,
      my_rating: null,
    },
  ],
};

describe('describeTransition', () => {
  it('décrit un bon enchaînement avec l’écart signé', () => {
    expect(describeTransition(GOOD)).toEqual({ kind: 'ok', text: '→ +0,8 % · Tonalité voisine' });
    expect(describeTransition({ ...GOOD, bpm_change: -3 }).text).toBe(
      '→ −3,0 % · Tonalité voisine',
    );
    expect(describeTransition({ ...GOOD, half_double: true }).text).toBe(
      '→ ½ / ×2 tempo · Tonalité voisine',
    );
  });

  it('alerte sur le tempo, pas sur une tonalité éloignée', () => {
    expect(describeTransition(TOO_FAST)).toEqual({ kind: 'warn', text: '⚠ tempo +8,0 %' });
    const farKey = { ...GOOD, key_move: null, key_distance: 5, compatible: false };
    expect(describeTransition(farKey)).toEqual({
      kind: 'far',
      text: '→ +0,8 % · Tonalité éloignée (5 crans)',
    });
    expect(describeTransition({ ...farKey, tempo_ok: false, bpm_change: -9.1 }).text).toBe(
      '⚠ tempo −9,1 % et tonalité éloignée (5 crans)',
    );
    // 6B -> 8A : deux crans ET changement de mode (la diagonale, elle, n'est qu'à un cran)
    const farAndOtherMode = { ...farKey, key_distance: 2, same_mode: false };
    expect(describeTransition(farAndOtherMode).text).toBe(
      '→ +0,8 % · Tonalité éloignée (2 crans et mineur ↔ majeur)',
    );
  });

  it('accepte la diagonale', () => {
    const diagonal = { ...GOOD, key_move: 'diagonal' as const, same_mode: false };
    expect(describeTransition(diagonal).text).toBe('→ +0,8 % · Diagonale (±1 et mineur ↔ majeur)');
  });

  it('signale un enchaînement inconnu', () => {
    expect(describeTransition(null).kind).toBe('unknown');
  });
});

describe('PlaylistDetailPage', () => {
  let http: HttpTestingController;
  let navigate: ReturnType<typeof vi.fn>;
  let saveText: ReturnType<typeof vi.fn>;
  let player: FakeAudioPlayerService;
  let access: FakeAccessService;

  beforeEach(() => {
    navigate = vi.fn().mockResolvedValue(true);
    saveText = vi.fn();
    player = new FakeAudioPlayerService();
    access = new FakeAccessService();
    TestBed.configureTestingModule({
      imports: [PlaylistDetailPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: CurrentPlaylistService, useValue: new FakeCurrentPlaylistService() },
        { provide: AudioPlayerService, useValue: player },
        { provide: FileDownloadService, useValue: { saveText } },
        { provide: AccessService, useValue: access },
        { provide: Router, useValue: { navigate } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ playlistId: 'set' }) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Affiche la page et répond à la requête du détail. */
  async function render(
    respond: (req: ReturnType<HttpTestingController['expectOne']>) => void,
  ): Promise<ComponentFixture<PlaylistDetailPage>> {
    const fixture = TestBed.createComponent(PlaylistDetailPage);
    fixture.detectChanges();
    respond(http.expectOne('/api/playlists/set'));
    await fixture.whenStable();
    return fixture;
  }

  /** Raccourci : éléments portant ce data-testid. */
  function all(fixture: ComponentFixture<PlaylistDetailPage>, id: string): HTMLElement[] {
    return Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`),
    );
  }

  it('affiche les morceaux et un enchaînement entre chaque paire', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));

    expect(all(fixture, 'item').map((i) => i.querySelector('.title')?.textContent)).toEqual([
      'Losing It',
      'Rock That Body',
      'Trop rapide',
    ]);
    const transitions = all(fixture, 'transition');
    expect(all(fixture, 'transition-text').map((t) => t.textContent?.trim())).toEqual([
      '→ +0,8 % · Tonalité voisine',
      '⚠ tempo +8,0 %',
    ]);
    expect(transitions[1].classList).toContain('warn');
    expect(all(fixture, 'summary')[0].textContent).toContain('1 saut de tempo ⚠');
    expect(all(fixture, 'imported').length).toBe(0);
    expect(all(fixture, 'undo').length).toBe(0); // rien à annuler
  });

  it('au lecteur d’écran : aucun bouton homonyme dans la liste, et un titre par partie', async () => {
    const page = (await render((req) => req.flush(PLAYLIST))).nativeElement as HTMLElement;
    const names = [...page.querySelectorAll('.list button')].map(
      (b) => b.getAttribute('aria-label') ?? b.textContent?.trim(),
    );

    expect(names).toContain('Retirer Rock That Body');
    expect(names).toContain('Ajouter ici, en ouverture');
    expect(names).toContain('Ajouter ici, après Losing It');
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
    expect([...page.querySelectorAll('h1, h2')].map((h) => h.textContent?.trim())).toEqual([
      'Set du samedi',
      'BPM morceau par morceau',
      'Parcours sur la roue de Camelot',
      'Morceaux du set',
    ]);
  });

  it('signale une playlist importée, modifiable comme les autres', async () => {
    const undo = { action: 'import' as const, saved_at: '2026-12-12T10:00:00Z' };
    const fixture = await render((req) =>
      req.flush({ ...PLAYLIST, source_provider: 'spotify', undo }),
    );

    expect(all(fixture, 'imported')[0].textContent).toContain('Importé de Spotify');
    expect(all(fixture, 'undo')[0].textContent).toContain('Annuler le réimport');
    for (const id of ['set-name', 'export-spotify', 'move-handle', 'remove-item', 'add-here']) {
      expect([id, all(fixture, id).length > 0]).toEqual([id, true]);
    }
  });

  it('en démo, garde l’édition, grise l’export vers Spotify et cache « Corriger »', async () => {
    access.demo.set(true);
    const fixture = await render((req) => req.flush(PLAYLIST));

    expect(all(fixture, 'export-spotify').length).toBe(0);
    const unavailable = all(fixture, 'unavailable').map((b) => b.textContent?.trim());
    expect(unavailable).toContain('Exporter vers Spotify');
    expect(unavailable).toContain('Proposer un ordre');
    expect((fixture.nativeElement as HTMLElement).querySelector('app-track-correction')).toBeNull();
    for (const id of ['set-name', 'move-handle', 'remove-item', 'add-here']) {
      expect([id, all(fixture, id).length > 0]).toEqual([id, true]);
    }
  });

  it('un clic sur le disque montre le morceau dans la liste', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    const last = all(fixture, 'item')[2];
    const scroll = vi.fn();
    last.scrollIntoView = scroll;
    document.body.append(fixture.nativeElement as HTMLElement);

    const disc = all(fixture, 'set-disc')[0];
    vi.spyOn(disc, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
    // Juste avant le bras (à droite par défaut) : le dernier morceau du set.
    disc.dispatchEvent(new MouseEvent('click', { clientX: 93, clientY: 35 }));
    fixture.detectChanges();

    expect(scroll).toHaveBeenCalled();
    expect(last.classList).toContain('arrived');
  });

  it('ouvrir un set en fait le set en cours', async () => {
    await render((req) => req.flush(PLAYLIST));
    const current = TestBed.inject(CurrentPlaylistService) as unknown as FakeCurrentPlaylistService;
    current.sets.set([PLAYLIST]);
    expect(current.current()?.id).toBe('set');
    expect(current.trackIds().has('t2')).toBe(true);
  });

  it('gère une playlist inconnue', async () => {
    const fixture = await render((req) =>
      req.flush({ detail: 'Playlist inconnue' }, { status: 404, statusText: '' }),
    );
    expect(all(fixture, 'not-found').length).toBe(1);
  });

  /** Double-clique sur le titre et renvoie le champ du nom, déjà dans la page pour recevoir le focus. */
  async function startRename(
    fixture: ComponentFixture<PlaylistDetailPage>,
  ): Promise<HTMLInputElement> {
    document.body.append(fixture.nativeElement as HTMLElement);
    all(fixture, 'set-name')[0].dispatchEvent(new MouseEvent('dblclick'));
    await fixture.whenStable();
    return all(fixture, 'rename-input')[0] as HTMLInputElement;
  }

  it('renomme le set en double-cliquant sur son titre, Entrée pour enregistrer', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    const input = await startRename(fixture);
    expect(document.activeElement).toBe(input);
    expect(input.selectionEnd).toBe(PLAYLIST.name.length); // prêt à remplacer l'ancien nom

    input.value = 'Set du dimanche';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    const req = http.expectOne('/api/playlists/set'); // une seule requête
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ name: 'Set du dimanche' });
    req.flush({ ...PLAYLIST, name: 'Set du dimanche' });
    await fixture.whenStable();

    expect(all(fixture, 'set-name')[0].textContent?.trim()).toBe('Set du dimanche');
  });

  it('s’ouvre aussi avec Entrée, puis rend le focus au titre', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    document.body.append(fixture.nativeElement as HTMLElement);
    const enter = new KeyboardEvent('keydown', { key: 'Enter' });
    all(fixture, 'set-name')[0].dispatchEvent(enter);
    await fixture.whenStable();

    const escape = new KeyboardEvent('keydown', { key: 'Escape' });
    all(fixture, 'rename-input')[0].dispatchEvent(escape);
    await fixture.whenStable();
    expect(document.activeElement).toBe(all(fixture, 'set-name')[0]);
  });

  it('garde l’ancien nom avec Échap, ou si le champ est vide', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    let input = await startRename(fixture);
    input.value = 'Autre nom';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(all(fixture, 'set-name')[0].textContent?.trim()).toBe(PLAYLIST.name);

    input = await startRename(fixture);
    input.value = '  ';
    input.blur();
    await fixture.whenStable();
    expect(all(fixture, 'set-name')[0].textContent?.trim()).toBe(PLAYLIST.name);
    http.expectNone((r) => r.method === 'PATCH');
  });

  it('duplique le set et ouvre la copie', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    all(fixture, 'duplicate')[0].click();
    http.expectOne('/api/playlists/set/copy').flush({ ...PLAYLIST, id: 'copy' });

    expect(navigate).toHaveBeenCalledWith(['/playlists', 'copy']);
  });

  it('supprime après confirmation puis revient à la liste', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);

    all(fixture, 'delete')[0].click();
    http.expectOne('/api/playlists/set').flush(null, { status: 204, statusText: '' });

    expect(navigate).toHaveBeenCalledWith(['/playlists']);
    confirm.mockRestore();
  });

  /** Simule un glisser-déposer du morceau à la position `from` vers `to`. */
  function dragAndDrop(
    fixture: ComponentFixture<PlaylistDetailPage>,
    from: number,
    to: number,
  ): void {
    fixture.debugElement
      .query(By.directive(CdkDropList))
      .triggerEventHandler('cdkDropListDropped', { previousIndex: from, currentIndex: to });
    fixture.detectChanges();
  }

  /** Titres affichés, dans l'ordre. */
  function titles(fixture: ComponentFixture<PlaylistDetailPage>): (string | null | undefined)[] {
    return all(fixture, 'item').map((i) => i.querySelector('.title')?.textContent);
  }

  it('déplace un morceau : affiché tout de suite, enregistré, puis enchaînements recalculés', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));

    dragAndDrop(fixture, 2, 0);
    expect(titles(fixture)).toEqual(['Trop rapide', 'Losing It', 'Rock That Body']);

    const req = http.expectOne('/api/playlists/set/order');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ item_ids: [3, 1, 2] });
    req.flush(null, { status: 204, statusText: '' });
    // rechargement discret : la page ne repasse pas par « Chargement… »
    expect(all(fixture, 'loading').length).toBe(0);
    http.expectOne('/api/playlists/set').flush(PLAYLIST);
  });

  it('déplace un morceau avec les flèches, un déplacement à la fois', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    /** Appuie sur une touche depuis la poignée de la ligne `row`. */
    const press = (row: number, key: string): void => {
      all(fixture, 'move-handle')[row].dispatchEvent(new KeyboardEvent('keydown', { key }));
      fixture.detectChanges();
    };

    press(0, 'ArrowUp'); // déjà en tête : rien
    http.expectNone('/api/playlists/set/order');

    press(0, 'ArrowDown');
    expect(titles(fixture)).toEqual(['Rock That Body', 'Losing It', 'Trop rapide']);
    press(1, 'ArrowDown'); // ignoré : le premier n'est pas encore enregistré
    const req = http.expectOne('/api/playlists/set/order');
    expect(req.request.body).toEqual({ item_ids: [2, 1, 3] });
    req.flush(null, { status: 204, statusText: '' });
    http.expectOne('/api/playlists/set').flush(PLAYLIST);
  });

  it('déplace un morceau glissé sur la courbe du BPM', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    const curve = fixture.debugElement.query(By.directive(PlaylistCurveComponent))
      .componentInstance as PlaylistCurveComponent;

    curve.moved.emit({ from: 2, to: 0 });
    fixture.detectChanges();
    expect(titles(fixture)).toEqual(['Trop rapide', 'Losing It', 'Rock That Body']);

    const req = http.expectOne('/api/playlists/set/order');
    expect(req.request.body).toEqual({ item_ids: [3, 1, 2] });
    req.flush(null, { status: 204, statusText: '' });
    http.expectOne('/api/playlists/set').flush(PLAYLIST);
  });

  it('recharge si la playlist a changé entre-temps (422)', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));

    dragAndDrop(fixture, 0, 1);
    http
      .expectOne('/api/playlists/set/order')
      .flush({ detail: 'La playlist a changé' }, { status: 422, statusText: '' });
    http.expectOne('/api/playlists/set').flush(PLAYLIST);
    await fixture.whenStable();

    expect(all(fixture, 'action-error')[0].textContent).toContain('a changé entre-temps');
    expect(titles(fixture)).toEqual(['Losing It', 'Rock That Body', 'Trop rapide']);
  });

  it('retire un morceau', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));

    all(fixture, 'remove-item')[1].click();
    const req = http.expectOne('/api/playlists/set/items/2');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: '' });
    http
      .expectOne('/api/playlists/set')
      .flush({ ...PLAYLIST, items: [PLAYLIST.items[0], PLAYLIST.items[2]] });
    await fixture.whenStable();

    expect(titles(fixture)).toEqual(['Losing It', 'Trop rapide']);
  });

  it('annule la dernière modification, puis propose de la rétablir', async () => {
    const fixture = await render((req) =>
      req.flush({ ...PLAYLIST, undo: { action: 'remove', saved_at: '2026-10-26T10:00:00Z' } }),
    );
    expect(all(fixture, 'undo')[0].textContent).toContain('Annuler le retrait');

    all(fixture, 'undo')[0].click();
    const req = http.expectOne('/api/playlists/set/undo');
    expect(req.request.method).toBe('POST');
    req.flush(null, { status: 204, statusText: '' });
    http
      .expectOne('/api/playlists/set')
      .flush({ ...PLAYLIST, undo: { action: 'undo', saved_at: '2026-10-26T10:01:00Z' } });
    await fixture.whenStable();

    expect(all(fixture, 'undo')[0].textContent).toContain('Rétablir');
  });

  it('allume un instant les morceaux qui viennent d’arriver (ici, un retrait annulé)', async () => {
    const before = { ...PLAYLIST, items: PLAYLIST.items.slice(0, 2) };
    const fixture = await render((req) =>
      req.flush({ ...before, undo: { action: 'remove', saved_at: '2026-10-26T10:00:00Z' } }),
    );
    expect(all(fixture, 'item').filter((i) => i.classList.contains('arrived')).length).toBe(0);

    all(fixture, 'undo')[0].click();
    http.expectOne('/api/playlists/set/undo').flush(null, { status: 204, statusText: '' });
    http.expectOne('/api/playlists/set').flush(PLAYLIST);
    await fixture.whenStable();

    const lit = all(fixture, 'item').map((i) => i.classList.contains('arrived'));
    expect(lit).toEqual([false, false, true]);
  });

  it('fait danser l’égaliseur du morceau qui joue et couler la lumière vers le suivant', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));

    player.toggle('t1');
    fixture.detectChanges();
    const playing = all(fixture, 'transition').map((t) => t.classList.contains('playing'));
    expect(playing).toEqual([true, false]);
    const items = all(fixture, 'item');
    expect(items.map((i) => i.querySelector('[data-testid="equalizer"]') !== null)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('ajoute un morceau à la place choisie, puis se place juste après lui', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    // En ouverture, entre chaque paire, en fin.
    expect(all(fixture, 'add-here').length).toBe(4);

    all(fixture, 'add-here')[2].click();
    fixture.detectChanges();
    expect(all(fixture, 'panel-place')[0].textContent).toContain(
      'Entre Rock That Body et Trop rapide',
    );
    http
      .expectOne((r) => r.url === '/api/tracks/t2/bridges/t3')
      .flush([
        {
          track_id: 'p1',
          title: 'Pont',
          artists: [],
          bpm: 124.5,
          camelot: '6A',
          score: 0.8,
          favorite: false,
          mine: true,
          incoming: GOOD,
          incoming_score: 0.9,
          outgoing: GOOD,
          outgoing_score: 0.8,
        },
      ]);
    fixture.detectChanges();
    all(fixture, 'insert-bridge')[0].click();
    const insert = http.expectOne('/api/playlists/set/items');
    expect(insert.request.body).toEqual({ track_id: 'p1', position: 2 });
    insert.flush({ item_id: 9, position: 2 });

    const added: PlaylistItem = {
      ...PLAYLIST.items[0],
      item_id: 9,
      track: { ...PLAYLIST.items[0].track, id: 'p1', title: 'Pont' },
    };
    const [a, b, c] = PLAYLIST.items;
    http.expectOne('/api/playlists/set').flush({ ...PLAYLIST, items: [a, b, added, c] });
    fixture.detectChanges();
    expect(all(fixture, 'panel-place')[0].textContent).toContain('Entre Pont et Trop rapide');
    http.expectOne((r) => r.url === '/api/tracks/p1/bridges/t3').flush([]);

    all(fixture, 'close-panel')[0].click();
    fixture.detectChanges();
    expect(all(fixture, 'panel-place').length).toBe(0);
  });

  it('propose un ordre sur une playlist modifiable, et recharge après « Appliquer »', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    all(fixture, 'propose-order')[0].click();
    http.expectOne('/api/playlists/set/order/proposal').flush({
      item_ids: [3, 2, 1],
      before: { refused: 1, mean_score: 0.4 },
      after: { refused: 0, mean_score: 0.8 },
      unanalysed: 0,
      steps: [
        { transition: GOOD, score: 0.8 },
        { transition: GOOD, score: 0.8 },
      ],
    });
    fixture.detectChanges();
    all(fixture, 'apply-order')[0].click();
    http.expectOne('/api/playlists/set/order').flush(null);

    http.expectOne('/api/playlists/set').flush(PLAYLIST);
  });

  it('exporte vers Spotify et affiche le bilan et le lien', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    const button = all(fixture, 'export-spotify')[0] as HTMLButtonElement;
    expect(button.textContent).toContain('Exporter vers Spotify');

    button.click();
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    const req = http.expectOne('/api/playlists/set/export/spotify');
    expect(req.request.method).toBe('POST');
    req.flush({
      url: 'https://open.spotify.com/playlist/sp1',
      created: true,
      exported: 2,
      skipped: 1,
      exported_at: '2026-10-16T15:00:00Z',
    });
    await fixture.whenStable();

    const result = all(fixture, 'export-result')[0].textContent ?? '';
    expect(result).toContain('Playlist créée sur Spotify');
    expect(result).toContain('2 titres');
    expect(result).toContain('1 ignoré (pas sur Spotify)');
    expect(all(fixture, 'open-spotify')[0].getAttribute('href')).toBe(
      'https://open.spotify.com/playlist/sp1',
    );
    expect(button.textContent).toContain('Mettre à jour sur Spotify');
  });

  it('propose « Mettre à jour » si elle est déjà exportée', async () => {
    const exported = await render((req) =>
      req.flush({
        ...PLAYLIST,
        spotify_export: {
          url: 'https://open.spotify.com/playlist/sp1',
          exported_at: '2026-10-16T15:00:00Z',
        },
      }),
    );
    expect(all(exported, 'export-spotify')[0].textContent).toContain('Mettre à jour sur Spotify');
    expect(all(exported, 'spotify-export')[0].textContent).toContain('Exportée le 16/10/2026');
  });

  it("affiche l'erreur Spotify sans quitter la page (session Spotify expirée)", async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    all(fixture, 'export-spotify')[0].click();
    http
      .expectOne('/api/playlists/set/export/spotify')
      .flush(
        { detail: 'Session Spotify expirée : reconnecte-toi' },
        { status: 401, statusText: '' },
      );
    await fixture.whenStable();

    expect(all(fixture, 'action-error')[0].textContent).toContain('reconnecte-toi');
    expect(all(fixture, 'item').length).toBe(3);
  });

  it('télécharge la playlist en TXT détaillé ou en tracklist', async () => {
    const fixture = await render((req) => req.flush({ ...PLAYLIST, source_provider: 'spotify' }));

    all(fixture, 'download-detailed')[0].click();
    expect(saveText).toHaveBeenLastCalledWith(
      'Set du samedi.txt',
      expect.stringContaining('⚠ tempo +8,0 %'),
    );
    all(fixture, 'download-tracklist')[0].click();
    expect(saveText).toHaveBeenLastCalledWith(
      'Set du samedi (tracklist).txt',
      expect.stringContaining('02. FISHER – Rock That Body\n'),
    );
  });

  it('recalcule les enchaînements après une correction', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    all(fixture, 'correct')[2].click();
    fixture.detectChanges();
    const bpm = all(fixture, 'correction-bpm')[0] as HTMLInputElement;
    bpm.value = '125';
    all(fixture, 'correction-save')[0].click();
    http
      .expectOne('/api/tracks/t3/correction')
      .flush({ ...TRACK, id: 't3', bpm: 125, bpm_source: 'manual' });

    http.expectOne('/api/playlists/set').flush(PLAYLIST); // rechargement discret
    expect(all(fixture, 'loading').length).toBe(0);
  });

  it('propose d’écouter chaque morceau', async () => {
    const fixture = await render((req) => req.flush(PLAYLIST));
    expect(all(fixture, 'play').length).toBe(3);
  });

  it('montre ma note d’un enchaînement si elle existe', async () => {
    const items = [
      { ...PLAYLIST.items[0], my_rating: { rating: 4, comment: null } },
      ...PLAYLIST.items.slice(1),
    ];
    const fixture = await render((req) => req.flush({ ...PLAYLIST, items }));

    // Les boutons 1 à 5 n'apparaissent qu'après l'écoute : seule ma note déjà donnée se voit.
    expect(all(fixture, 'transition-rating').length).toBe(0);
    expect(all(fixture, 'rating-given').map((r) => r.textContent?.trim())).toEqual([
      'Ma note : 4/5',
    ]);
  });
});
