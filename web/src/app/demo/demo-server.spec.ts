import { DEMO_ME, DemoRequest, DemoServer, RESERVE_NAME } from './demo-server';
import { DEMO_TEST_DATA } from './demo-test-data';
import type { PlaylistDetail, PlaylistSummary } from '../core/api/playlist.service';
import type { Bridge, CatalogPage, SetPath, Suggestion } from '../core/api/catalog.service';

describe('DemoServer', () => {
  let server: DemoServer;
  let clock: number;

  beforeEach(() => {
    clock = Date.UTC(2026, 11, 15, 12);
    server = new DemoServer(DEMO_TEST_DATA, () => new Date((clock += 1000)));
  });

  /** Envoie une requête au faux serveur. */
  function call(
    method: string,
    path: string,
    body: unknown = null,
    params: Record<string, string> = {},
  ) {
    const request: DemoRequest = {
      method,
      path,
      body,
      params: { get: (name) => params[name] ?? null },
    };
    return server.handle(request);
  }

  /** Lit une réponse réussie. */
  function body<T>(
    method: string,
    path: string,
    payload: unknown = null,
    params: Record<string, string> = {},
  ): T {
    const answer = call(method, path, payload, params);
    expect([path, answer.status < 400]).toEqual([path, true]);
    return answer.body as T;
  }

  /** Identifiant de la playlist de ce nom. */
  function playlistId(name: string): string {
    return body<PlaylistSummary[]>('GET', '/playlists').find((p) => p.name === name)!.id;
  }

  it('ouvre la démo avec le set en tête, puis la réserve', () => {
    expect(body('POST', '/demo')).toEqual(DEMO_ME);
    const playlists = body<PlaylistSummary[]>('GET', '/playlists');
    expect(playlists.map((p) => [p.name, p.track_count])).toEqual([
      ['Mon set', 2],
      [RESERVE_NAME, 1],
    ]);
  });

  it('donne l’enchaînement de chaque morceau vers le suivant, lu dans la table du SQL', () => {
    const detail = body<PlaylistDetail>('GET', `/playlists/${playlistId('Mon set')}`);

    expect(detail.items.map((i) => i.track.title)).toEqual(['Un', 'Deux']);
    expect(detail.items[0].transition_to_next).toEqual({
      key_move: 'adjacent',
      key_distance: 1,
      half_double: false,
      bpm_diff: 0.0167,
      bpm_change: 1.7,
      tempo_ok: true,
      same_mode: true,
      compatible: true,
    });
    expect(detail.items[1].transition_to_next).toBeNull();
    expect(detail.items[0].track).toMatchObject({
      bpm: 120,
      camelot: '8A',
      analysis_status: 'done',
      mine: true,
    });
  });

  it('ajoute, déplace, retire, annule puis rétablit', () => {
    const id = playlistId('Mon set');
    const titles = () =>
      body<PlaylistDetail>('GET', `/playlists/${id}`).items.map((i) => i.track.title);

    expect(body('POST', `/playlists/${id}/items`, { track_id: 'demo-03', position: 1 })).toEqual({
      item_id: 4,
      position: 1,
    });
    expect(titles()).toEqual(['Un', 'Trois', 'Deux']);

    const items = body<PlaylistDetail>('GET', `/playlists/${id}`).items.map((i) => i.item_id);
    expect(call('PUT', `/playlists/${id}/order`, { item_ids: [...items].reverse() }).status).toBe(
      204,
    );
    expect(titles()).toEqual(['Deux', 'Trois', 'Un']);
    expect(call('PUT', `/playlists/${id}/order`, { item_ids: [items[0]] }).status).toBe(422);

    expect(call('DELETE', `/playlists/${id}/items/${items[1]}`).status).toBe(204);
    expect(titles()).toEqual(['Deux', 'Un']);
    expect(body<PlaylistDetail>('GET', `/playlists/${id}`).undo?.action).toBe('remove');

    call('POST', `/playlists/${id}/undo`);
    expect(titles()).toEqual(['Deux', 'Trois', 'Un']);
    call('POST', `/playlists/${id}/undo`);
    expect(titles()).toEqual(['Deux', 'Un']);
  });

  it('crée, renomme, copie et supprime des sets', () => {
    const created = body<PlaylistSummary>('POST', '/playlists', { name: '  Nouveau  ' });
    expect(created.name).toBe('Nouveau');
    expect(call('POST', '/playlists', { name: ' ' }).status).toBe(422);
    expect(
      body<PlaylistSummary>('PATCH', `/playlists/${created.id}`, { name: 'Renommé' }).name,
    ).toBe('Renommé');
    const copy = body<PlaylistSummary>('POST', `/playlists/${playlistId('Mon set')}/copy`);
    expect([copy.name, copy.track_count]).toEqual(['Mon set (copie)', 2]);
    expect(call('DELETE', `/playlists/${created.id}`).status).toBe(204);
    expect(call('GET', `/playlists/${created.id}`).status).toBe(404);
  });

  it('propose les morceaux compatibles, du meilleur score au moins bon', () => {
    const found = body<Suggestion[]>('GET', '/tracks/demo-01/suggestions');
    expect(found.map((s) => [s.track_id, s.score, s.bpm_diff_pct])).toEqual([
      ['demo-03', 0.977, 0.8],
      ['demo-02', 0.912, 1.7],
    ]);
    expect(body<Suggestion[]>('GET', '/tracks/demo-03/suggestions').map((s) => s.track_id)).toEqual(
      ['demo-01'],
    );
  });

  it("suit l'écart de BPM demandé, et refuse un écart non précalculé", () => {
    const at = (tolerance: string) =>
      body<Suggestion[]>('GET', '/tracks/demo-01/suggestions', null, {
        bpm_tolerance: tolerance,
      }).map((s) => s.track_id);
    expect(at('0.01')).toEqual(['demo-03']);
    expect(at('0.06')).toEqual(['demo-03', 'demo-02']);
    expect(call('GET', '/tracks/demo-01/suggestions', null, { bpm_tolerance: '0.5' }).status).toBe(
      422,
    );
  });

  it('filtre et trie le catalogue comme le serveur', () => {
    const titles = (params: Record<string, string>) =>
      body<CatalogPage>('GET', '/tracks', null, params).items.map((t) => t.title);

    expect(titles({ scope: 'all', sort: 'title' })).toEqual(['Deux', 'Trois', 'Un']);
    expect(titles({ scope: 'all', sort: 'bpm' })).toEqual(['Un', 'Trois', 'Deux']);
    expect(titles({ scope: 'all', q: 'alpha' })).toEqual(['Trois', 'Un']);
    expect(titles({ scope: 'all', key: '8a', bpm_min: '121' })).toEqual(['Trois']);
    expect(
      body<CatalogPage>('GET', '/tracks', null, { scope: 'all', limit: '1', offset: '1' }),
    ).toMatchObject({
      total: 3,
    });
    expect(call('GET', '/tracks', null, { key: 'Am' }).status).toBe(422);
  });

  it('compte les liens de chaque morceau avec un set, dans les deux sens', () => {
    const set = playlistId('Mon set');
    const page = body<CatalogPage>('GET', '/tracks', null, {
      scope: 'all',
      fits: set,
      fits_only: 'true',
    });

    expect(page.items.map((t) => [t.title, t.fit_count])).toEqual([['Trois', 2]]);
  });

  it('garde les favoris et donne la vidéo choisie à la main', () => {
    expect(call('PUT', '/tracks/demo-03/favorite').status).toBe(204);
    expect(
      body<CatalogPage>('GET', '/tracks', null, { favorites: 'true' }).items.map((t) => t.id),
    ).toEqual(['demo-03']);
    expect(body('GET', '/tracks/demo-02/video')).toEqual({
      video_id: 'bbbbbbbbbbb',
      origin: 'manual',
    });
  });

  it('propose un pont entre deux morceaux qui ne passent pas, avec ses deux enchaînements', () => {
    const [bridge, ...others] = body<Bridge[]>('GET', '/tracks/demo-03/bridges/demo-02');

    expect(others).toEqual([]);
    expect(bridge.track_id).toBe('demo-01');
    expect([bridge.incoming.key_move, bridge.outgoing.key_move]).toEqual(['same', 'adjacent']);
    expect([bridge.incoming_score, bridge.outgoing_score]).toEqual([0.978, 0.912]);
    expect(bridge.score).toBe(0.912); // le plus faible des deux
    expect(body('GET', '/tracks/demo-01/bridges/demo-02')).toEqual([]);
    expect(call('GET', '/tracks/inconnu/bridges/demo-02').status).toBe(404);
  });

  it('ne propose en pont que mes morceaux', () => {
    const set = body<PlaylistSummary[]>('GET', '/playlists').find((p) => p.name === 'Mon set')!;
    call('DELETE', `/playlists/${set.id}`);

    expect(body('GET', '/tracks/demo-03/bridges/demo-02')).toEqual([]);
    expect(body('GET', '/tracks/demo-03/bridges/demo-02', null, { scope: 'all' })).toHaveLength(1);
  });

  it('propose un chemin quand aucun pont n’existe', () => {
    server = new DemoServer({ ...DEMO_TEST_DATA, bridges: [], paths: [[2, 1, [[0]]]] });

    expect(body('GET', '/tracks/demo-03/bridges/demo-02')).toEqual([]);
    const [path] = body<SetPath[]>('GET', '/tracks/demo-03/paths/demo-02');
    expect(path.tracks.map((t) => t.id)).toEqual(['demo-01']);
    expect(path.steps.map((s) => s.transition.compatible)).toEqual([true, true]);
    expect(path.score).toBe(0.912);
  });

  it('répond 404 à ce que la démo ne propose pas', () => {
    expect(call('GET', '/tracks/demo-01/placements').status).toBe(404);
    expect(call('POST', '/playlists/x/export/spotify').status).toBe(404);
    expect(call('GET', '/explore/sources').status).toBe(404);
  });
});
