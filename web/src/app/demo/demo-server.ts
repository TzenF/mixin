import type {
  Bridge,
  CatalogTrack,
  KeyMove,
  SetPath,
  Suggestion,
} from '../core/api/catalog.service';
import type {
  PlaylistDetail,
  PlaylistSummary,
  Transition,
  UndoAction,
} from '../core/api/playlist.service';
import type { Me } from '../core/api/auth.service';
import { DemoData, DemoPairRow, DemoSuggestionRow, DemoTrack } from './demo-data';

/** Une requête adressée au faux serveur : méthode, chemin sans `/api`, paramètres et corps. */
export interface DemoRequest {
  method: string;
  path: string;
  params: { get(name: string): string | null };
  body: unknown;
}

/** Réponse du faux serveur : code HTTP et corps (null = vide). */
export interface DemoResponse {
  status: number;
  body: unknown;
}

/** Le visiteur de la démo. */
export const DEMO_ME: Me = {
  id: 'demo',
  display_name: 'Visiteur',
  spotify_connected: false,
  demo: true,
};

/** Nom de la playlist des morceaux à piocher (comme RESERVE_NAME côté serveur). */
export const RESERVE_NAME = 'Réserve';

/** Un élément d'une playlist de la démo. */
interface Item {
  item_id: number;
  track_id: string;
}

/** Une playlist de la démo, en mémoire. */
interface Playlist {
  id: string;
  name: string;
  items: Item[];
  updated_at: string;
  slot_minutes: number | null;
  played_percent: number;
  undo: { action: UndoAction; saved_at: string; items: Item[] } | null;
}

/** Enchaînement lu dans la table calculée par le SQL. */
interface Pair {
  key_move: KeyMove | null;
  key_distance: number;
  half_double: boolean;
  bpm_diff: number;
  bpm_change: number;
  compatible: boolean;
  score: number | null;
}

/** Une route : méthode, motif du chemin, et ce qu'elle fait des morceaux du chemin. */
type Route = [string, RegExp, (request: DemoRequest, ...parts: string[]) => DemoResponse];

/** Réponse JSON réussie. */
function ok(body: unknown, status = 200): DemoResponse {
  return { status, body };
}

/** Réponse vide (204). */
function done(): DemoResponse {
  return { status: 204, body: null };
}

/** Réponse d'erreur, avec le même corps que FastAPI. */
function fail(status: number, detail: string): DemoResponse {
  return { status, body: { detail } };
}

/** Tri des titres comme le `lower(t.title), t.id` du serveur. */
function byTitle(a: DemoTrack, b: DemoTrack): number {
  return a.title.toLowerCase().localeCompare(b.title.toLowerCase()) || a.id.localeCompare(b.id);
}

/** Lit un objet JSON reçu ; objet vide si le corps n'en est pas un. */
function record(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
}

/**
 * Faux serveur de la démo statique : répond comme l'API aux pages Sets, Morceaux et suggestions, à partir des
 * données en dur. Tout reste en mémoire. Les enchaînements viennent de la table calculée par le SQL : rien de la
 * règle n'est recalculé ici.
 */
export class DemoServer {
  private readonly tracks = new Map<string, DemoTrack>();
  private readonly pairs = new Map<string, Pair>();
  private readonly favorites = new Set<string>();
  private playlists: Playlist[] = [];
  private nextItemId = 1;
  private nextPlaylistId = 1;
  private readonly routes: Route[] = [
    ['GET', /^\/auth\/me$/, () => ok(DEMO_ME)],
    ['POST', /^\/auth\/logout$/, () => done()],
    ['POST', /^\/demo$/, () => ok(DEMO_ME, 201)],
    ['POST', /^\/demo\/reset$/, () => done()],
    ['GET', /^\/health$/, () => ok({ status: 'ok', database: true, queue: true })],
    ['GET', /^\/transitions\/ratings\/count$/, () => ok({ count: 0 })],
    ['GET', /^\/playlists$/, () => ok(this.summaries())],
    ['GET', /^\/playlists\/keys$/, () => ok(this.keys())],
    ['POST', /^\/playlists$/, (r) => this.create(r)],
    ['GET', /^\/playlists\/([^/]+)$/, (_, id) => this.detail(id)],
    ['PATCH', /^\/playlists\/([^/]+)$/, (r, id) => this.update(r, id)],
    ['DELETE', /^\/playlists\/([^/]+)$/, (_, id) => this.remove(id)],
    ['POST', /^\/playlists\/([^/]+)\/items$/, (r, id) => this.addTrack(r, id)],
    ['POST', /^\/playlists\/([^/]+)\/items\/batch$/, (r, id) => this.insertTracks(r, id)],
    ['POST', /^\/playlists\/([^/]+)\/items\/remove$/, (r, id) => this.removeItems(r, id)],
    ['DELETE', /^\/playlists\/([^/]+)\/items\/(\d+)$/, (_, id, item) => this.removeItem(id, item)],
    ['POST', /^\/playlists\/([^/]+)\/copy$/, (_, id) => this.copy(id)],
    ['PUT', /^\/playlists\/([^/]+)\/order$/, (r, id) => this.reorder(r, id)],
    ['POST', /^\/playlists\/([^/]+)\/undo$/, (_, id) => this.undo(id)],
    ['GET', /^\/tracks$/, (r) => this.catalog(r)],
    ['GET', /^\/tracks\/library-map$/, () => ok(this.libraryMap())],
    ['GET', /^\/tracks\/([^/]+)$/, (_, id) => this.track(id)],
    ['GET', /^\/tracks\/([^/]+)\/suggestions$/, (r, id) => this.suggestions(r, id)],
    ['GET', /^\/tracks\/([^/]+)\/bridges\/([^/]+)$/, (r, a, b) => this.bridges(r, a, b)],
    ['GET', /^\/tracks\/([^/]+)\/paths\/([^/]+)$/, (r, a, b) => this.paths(r, a, b)],
    ['GET', /^\/tracks\/([^/]+)\/video$/, (_, id) => this.video(id)],
    ['PUT', /^\/tracks\/([^/]+)\/favorite$/, (_, id) => this.favorite(id, true)],
    ['DELETE', /^\/tracks\/([^/]+)\/favorite$/, (_, id) => this.favorite(id, false)],
  ];

  /** Prépare la démo : le set, puis la réserve, comme le compte modèle. */
  constructor(
    private readonly data: DemoData,
    private readonly now: () => Date = () => new Date(),
  ) {
    for (const track of data.tracks) {
      this.tracks.set(track.id, track);
    }
    for (const [
      source,
      target,
      key_move,
      key_distance,
      half_double,
      bpm_diff,
      bpm_change,
      compatible,
      score,
    ] of data.pairs as DemoPairRow[]) {
      this.pairs.set(`${source}>${target}`, {
        key_move,
        key_distance,
        half_double,
        bpm_diff,
        bpm_change,
        compatible,
        score,
      });
    }
    // La réserve d'abord : la playlist la plus récente (le set) est celle que l'accueil reprend.
    this.newPlaylist(RESERVE_NAME, data.reserve);
    this.newPlaylist(data.set_name, data.set);
  }

  /** Répond à une requête ; 404 pour ce que la démo ne propose pas. */
  handle(request: DemoRequest): DemoResponse {
    for (const [method, pattern, answer] of this.routes) {
      const match = request.method === method ? pattern.exec(request.path) : null;
      if (match) {
        return answer(request, ...match.slice(1).map(decodeURIComponent));
      }
    }
    return fail(404, 'Pas disponible dans la démo');
  }

  /** Crée une playlist avec ces morceaux. */
  private newPlaylist(name: string, trackIds: string[]): Playlist {
    const playlist: Playlist = {
      id: `demo-set-${this.nextPlaylistId++}`,
      name,
      items: trackIds.map((track_id) => ({ item_id: this.nextItemId++, track_id })),
      updated_at: this.now().toISOString(),
      slot_minutes: null,
      played_percent: 100,
      undo: null,
    };
    this.playlists.push(playlist);
    return playlist;
  }

  /** La playlist de cet identifiant, ou undefined. */
  private find(id: string): Playlist | undefined {
    return this.playlists.find((p) => p.id === id);
  }

  /** Résumé d'une playlist, comme PlaylistSummary. */
  private summary(p: Playlist): PlaylistSummary {
    return {
      id: p.id,
      name: p.name,
      source_provider: null,
      track_count: p.items.length,
      updated_at: p.updated_at,
      slot_minutes: p.slot_minutes,
      played_percent: p.played_percent,
    };
  }

  /** Les playlists, les plus récemment modifiées d'abord. */
  private summaries(): PlaylistSummary[] {
    return [...this.playlists]
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at) || b.id.localeCompare(a.id))
      .map((p) => this.summary(p));
  }

  /** Tonalités de chaque playlist, dans l'ordre. */
  private keys(): Record<string, string[]> {
    return Object.fromEntries(
      this.playlists.map((p) => [p.id, p.items.map((i) => this.tracks.get(i.track_id)!.camelot)]),
    );
  }

  /** Vrai si le morceau est dans une playlist ou en favori (le « mine » du serveur). */
  private isMine(trackId: string): boolean {
    return (
      this.favorites.has(trackId) ||
      this.playlists.some((p) => p.items.some((i) => i.track_id === trackId))
    );
  }

  /**
   * Avec combien de morceaux de la playlist ce morceau s'enchaîne, dans un sens ou dans l'autre (comme
   * `playlist_fit`, en lisant la table) ; null s'il y est déjà ou ne s'enchaîne avec aucun.
   */
  private fitCount(trackId: string, p: Playlist): number | null {
    const inside = new Set(p.items.map((i) => i.track_id));
    if (inside.has(trackId)) {
      return null;
    }
    let count = 0;
    for (const other of inside) {
      if (
        this.pairs.get(`${other}>${trackId}`)?.compatible ||
        this.pairs.get(`${trackId}>${other}`)?.compatible
      ) {
        count++;
      }
    }
    return count > 0 ? count : null;
  }

  /** Un morceau, comme CatalogTrack (fit_count : liens avec la playlist demandée, sinon null). */
  private catalogTrack(t: DemoTrack, fitsIn: Playlist | null = null): CatalogTrack {
    return {
      id: t.id,
      title: t.title,
      artists: t.artists,
      bpm: t.bpm,
      camelot: t.camelot,
      bpm_source: 'manual',
      key_source: 'manual',
      key_confidence: 1,
      analysis_status: 'done',
      favorite: this.favorites.has(t.id),
      mine: this.isMine(t.id),
      rank: null,
      fit_count: fitsIn ? this.fitCount(t.id, fitsIn) : null,
      duration_ms: t.duration_ms,
    };
  }

  /** Enchaînement de a vers b, comme la requête des playlists du serveur (tempo_ok, same_mode). */
  private transition(a: DemoTrack, b: DemoTrack): Transition {
    const pair = this.pairs.get(`${a.id}>${b.id}`)!;
    return {
      key_move: pair.key_move,
      key_distance: pair.key_distance,
      half_double: pair.half_double,
      bpm_diff: pair.bpm_diff,
      bpm_change: pair.bpm_change,
      tempo_ok: pair.bpm_diff <= this.data.bpm_tolerance,
      same_mode: a.camelot.at(-1) === b.camelot.at(-1),
      compatible: pair.compatible,
    };
  }

  /** Une playlist avec ses morceaux et l'enchaînement de chacun vers le suivant. */
  private detail(id: string): DemoResponse {
    const p = this.find(id);
    if (!p) {
      return fail(404, 'Playlist inconnue');
    }
    const body: PlaylistDetail = {
      ...this.summary(p),
      items: p.items.map((item, position) => {
        const track = this.tracks.get(item.track_id)!;
        const next = p.items[position + 1];
        return {
          item_id: item.item_id,
          position,
          track: this.catalogTrack(track),
          transition_to_next: next ? this.transition(track, this.tracks.get(next.track_id)!) : null,
          my_rating: null,
        };
      }),
      spotify_export: null,
      undo: p.undo ? { action: p.undo.action, saved_at: p.undo.saved_at } : null,
    };
    return ok(body);
  }

  /** Nom tel que le serveur l'accepte (1 à 100 caractères, espaces retirés), ou null. */
  private static playlistName(value: unknown): string | null {
    const name = typeof value === 'string' ? value.trim() : '';
    return name.length >= 1 && name.length <= 100 ? name : null;
  }

  /** Crée une playlist vide. */
  private create(request: DemoRequest): DemoResponse {
    const name = DemoServer.playlistName(record(request.body)['name']);
    return name === null
      ? fail(422, 'Nom invalide')
      : ok(this.summary(this.newPlaylist(name, [])), 201);
  }

  /** Change le nom, le créneau ou la part jouée. */
  private update(request: DemoRequest, id: string): DemoResponse {
    const p = this.find(id);
    if (!p) {
      return fail(404, 'Playlist inconnue');
    }
    const body = record(request.body);
    if ('name' in body) {
      const name = DemoServer.playlistName(body['name']);
      if (name === null) {
        return fail(422, 'Nom invalide');
      }
      p.name = name;
    }
    if ('slot_minutes' in body) {
      p.slot_minutes = typeof body['slot_minutes'] === 'number' ? body['slot_minutes'] : null;
    }
    if (typeof body['played_percent'] === 'number') {
      p.played_percent = body['played_percent'];
    }
    p.updated_at = this.now().toISOString();
    return ok(this.summary(p));
  }

  /** Supprime une playlist. */
  private remove(id: string): DemoResponse {
    const before = this.playlists.length;
    this.playlists = this.playlists.filter((p) => p.id !== id);
    return this.playlists.length < before ? done() : fail(404, 'Playlist inconnue');
  }

  /** Change les morceaux d'une playlist en gardant de quoi annuler (comme PlaylistEditor et save_undo). */
  private change(p: Playlist, action: UndoAction, items: Item[]): void {
    const at = this.now().toISOString();
    p.undo = { action, saved_at: at, items: p.items };
    p.items = items;
    p.updated_at = at;
  }

  /** Insère ces morceaux à cette place (au plus en fin) ; renvoie les éléments ajoutés. */
  private insert(id: string, trackIds: unknown, position: unknown): DemoResponse {
    const p = this.find(id);
    if (!p) {
      return fail(404, 'Playlist inconnue');
    }
    const ids = Array.isArray(trackIds)
      ? trackIds.filter((t): t is string => typeof t === 'string')
      : [];
    if (ids.length === 0 || ids.some((t) => !this.tracks.has(t))) {
      return fail(404, 'Morceau inconnu');
    }
    const at = Math.min(typeof position === 'number' ? position : p.items.length, p.items.length);
    const added = ids.map((track_id) => ({ item_id: this.nextItemId++, track_id }));
    this.change(p, 'add', [...p.items.slice(0, at), ...added, ...p.items.slice(at)]);
    return ok(
      added.map((item, i) => ({ item_id: item.item_id, position: at + i })),
      201,
    );
  }

  /** Ajoute un morceau en fin, ou à `position`. */
  private addTrack(request: DemoRequest, id: string): DemoResponse {
    const body = record(request.body);
    const answer = this.insert(id, [body['track_id']], body['position']);
    return answer.status === 201 ? ok((answer.body as unknown[])[0], 201) : answer;
  }

  /** Insère plusieurs morceaux d'un coup. */
  private insertTracks(request: DemoRequest, id: string): DemoResponse {
    const body = record(request.body);
    return this.insert(id, body['track_ids'], body['position']);
  }

  /** Retire ces éléments (les autres sont ignorés). */
  private removeItems(request: DemoRequest, id: string): DemoResponse {
    const p = this.find(id);
    if (!p) {
      return fail(404, 'Playlist inconnue');
    }
    const raw = record(request.body)['item_ids'];
    const gone = new Set(Array.isArray(raw) ? raw : []);
    this.change(
      p,
      'remove',
      p.items.filter((i) => !gone.has(i.item_id)),
    );
    return done();
  }

  /** Retire un élément ; 404 s'il n'y est pas. */
  private removeItem(id: string, itemId: string): DemoResponse {
    const p = this.find(id);
    const item = Number(itemId);
    if (!p || !p.items.some((i) => i.item_id === item)) {
      return fail(404, 'Morceau absent de la playlist');
    }
    this.change(
      p,
      'remove',
      p.items.filter((i) => i.item_id !== item),
    );
    return done();
  }

  /** Duplique une playlist en « X (copie) ». */
  private copy(id: string): DemoResponse {
    const p = this.find(id);
    if (!p) {
      return fail(404, 'Playlist inconnue');
    }
    const name = `${p.name} (copie)`.slice(0, 100);
    return ok(
      this.summary(
        this.newPlaylist(
          name,
          p.items.map((i) => i.track_id),
        ),
      ),
      201,
    );
  }

  /** Remet les éléments dans cet ordre ; 422 si la liste ne correspond plus au contenu. */
  private reorder(request: DemoRequest, id: string): DemoResponse {
    const p = this.find(id);
    if (!p) {
      return fail(404, 'Playlist inconnue');
    }
    const raw = record(request.body)['item_ids'];
    const order = Array.isArray(raw) ? raw : [];
    const items = order.map((itemId) => p.items.find((i) => i.item_id === itemId));
    if (
      items.length !== p.items.length ||
      new Set(order).size !== order.length ||
      items.includes(undefined)
    ) {
      return fail(422, "L'ordre ne correspond plus au contenu de la playlist");
    }
    this.change(p, 'reorder', items as Item[]);
    return done();
  }

  /** Annule la dernière modification des morceaux (la rétablit si c'était une annulation) ; 409 si rien. */
  private undo(id: string): DemoResponse {
    const p = this.find(id);
    if (!p) {
      return fail(404, 'Playlist inconnue');
    }
    if (!p.undo) {
      return fail(409, 'Rien à annuler');
    }
    this.change(p, 'undo', p.undo.items);
    return done();
  }

  /** Page du catalogue : filtres et tris du serveur (voir TrackRepository.catalog). */
  private catalog(request: DemoRequest): DemoResponse {
    const get = (name: string) => request.params.get(name);
    const scope = get('scope') ?? 'mine';
    const text = (get('q') ?? '').trim().toLowerCase();
    const bpmMin = get('bpm_min') === null ? null : Number(get('bpm_min'));
    const bpmMax = get('bpm_max') === null ? null : Number(get('bpm_max'));
    const key = (get('key') ?? '').trim().toUpperCase();
    if (key !== '' && !/^(1[0-2]|[1-9])[AB]$/.test(key)) {
      return fail(422, 'Tonalité inconnue : écrire 8A, 11B…');
    }
    const status = get('status');
    const favoritesOnly = get('favorites') === 'true';
    const fitsId = get('fits');
    const fitsIn = fitsId === null ? null : (this.find(fitsId) ?? null);
    if (fitsId !== null && fitsIn === null) {
      return fail(404, 'Playlist inconnue');
    }
    const fitsOnly = fitsIn !== null && get('fits_only') === 'true';
    const matches = [...this.tracks.values()].filter(
      (t) =>
        (scope !== 'mine' || this.isMine(t.id)) &&
        (scope !== 'new' || !this.isMine(t.id)) &&
        (!favoritesOnly || this.favorites.has(t.id)) &&
        (text === '' ||
          t.title.toLowerCase().includes(text) ||
          t.artists.some((a) => a.toLowerCase().includes(text))) &&
        (bpmMin === null || t.bpm >= bpmMin) &&
        (bpmMax === null || t.bpm <= bpmMax) &&
        (key === '' || t.camelot === key) &&
        (status === null || status === 'done') &&
        (!fitsOnly || this.fitCount(t.id, fitsIn) !== null),
    );
    const sort = get('sort') ?? 'title';
    matches.sort((a, b) => {
      if (sort === 'bpm') {
        return a.bpm - b.bpm || byTitle(a, b);
      }
      if (sort === 'key') {
        return (
          parseInt(a.camelot, 10) - parseInt(b.camelot, 10) ||
          a.camelot.localeCompare(b.camelot) ||
          a.bpm - b.bpm ||
          byTitle(a, b)
        );
      }
      return byTitle(a, b);
    });
    const offset = Number(get('offset') ?? 0);
    const limit = Number(get('limit') ?? 50);
    return ok({
      total: matches.length,
      items: matches.slice(offset, offset + limit).map((t) => this.catalogTrack(t, fitsIn)),
    });
  }

  /** Mes morceaux comptés par tonalité et par tranche de 2 BPM. */
  private libraryMap(): {
    tracks: number;
    keys: Record<string, number>;
    bpm_bins: Record<string, number>;
  } {
    const mine = [...this.tracks.values()].filter((t) => this.isMine(t.id));
    const keys: Record<string, number> = {};
    const bins: Record<string, number> = {};
    for (const t of mine) {
      keys[t.camelot] = (keys[t.camelot] ?? 0) + 1;
      const bin = String(Math.floor(t.bpm / 2) * 2);
      bins[bin] = (bins[bin] ?? 0) + 1;
    }
    return { tracks: mine.length, keys, bpm_bins: bins };
  }

  /** Un morceau ; 404 s'il est inconnu. */
  private track(id: string): DemoResponse {
    const t = this.tracks.get(id);
    return t ? ok(this.catalogTrack(t)) : fail(404, 'Morceau inconnu');
  }

  /** Morceaux qui s'enchaînent après celui-ci, du meilleur score au moins bon (comme suggest_tracks). */
  private suggestions(request: DemoRequest, id: string): DemoResponse {
    const seed = this.tracks.get(id);
    if (!seed) {
      return fail(404, 'Morceau inconnu');
    }
    const tolerance = request.params.get('bpm_tolerance') ?? String(this.data.bpm_tolerance);
    const rows: DemoSuggestionRow[] | undefined = this.data.suggestions[String(Number(tolerance))];
    if (!rows) {
      return fail(422, 'Écart de BPM non disponible dans la démo');
    }
    const onlyMine = (request.params.get('scope') ?? 'mine') === 'mine';
    const favoritesOnly = request.params.get('favorites') === 'true';
    const limit = Number(request.params.get('limit') ?? 20);
    const found: Suggestion[] = [];
    for (const [source, target, key_move, half_double, bpm_diff, score] of rows) {
      const t = this.tracks.get(target);
      if (
        source !== seed.id ||
        !t ||
        (onlyMine && !this.isMine(t.id)) ||
        (favoritesOnly && !this.favorites.has(t.id))
      ) {
        continue;
      }
      found.push({
        track_id: t.id,
        title: t.title,
        artists: t.artists,
        bpm: t.bpm,
        camelot: t.camelot,
        key_move,
        half_double,
        bpm_diff_pct: Math.round(bpm_diff * 1000) / 10,
        score,
        favorite: this.favorites.has(t.id),
        my_rating: null,
      });
    }
    found.sort(
      (a, b) =>
        b.score - a.score ||
        a.title.toLowerCase().localeCompare(b.title.toLowerCase()) ||
        a.track_id.localeCompare(b.track_id),
    );
    return ok(found.slice(0, limit));
  }

  /** Les morceaux qui passent entre a et b, du meilleur au moins bon (liste calculée avec la règle SQL). */
  private bridges(request: DemoRequest, fromId: string, toId: string): DemoResponse {
    const [a, b] = [this.tracks.get(fromId), this.tracks.get(toId)];
    if (!a || !b) {
      return fail(404, 'Morceau inconnu');
    }
    const onlyMine = (request.params.get('scope') ?? 'mine') === 'mine';
    const limit = Number(request.params.get('limit') ?? 5);
    const found: Bridge[] = this.between(this.data.bridges, a, b)
      .map((place) => this.data.tracks[place])
      .filter((t) => !onlyMine || this.isMine(t.id))
      .map((t) => {
        const [incoming, outgoing] = [this.step(a, t), this.step(t, b)];
        return {
          track_id: t.id,
          title: t.title,
          artists: t.artists,
          bpm: t.bpm,
          camelot: t.camelot,
          score: Math.min(incoming.score, outgoing.score),
          favorite: this.favorites.has(t.id),
          mine: this.isMine(t.id),
          incoming: incoming.transition,
          incoming_score: incoming.score,
          outgoing: outgoing.transition,
          outgoing_score: outgoing.score,
        };
      });
    return ok(found.slice(0, limit));
  }

  /** Les chemins de plusieurs morceaux entre a et b, quand aucun pont n'existe. */
  private paths(request: DemoRequest, fromId: string, toId: string): DemoResponse {
    const [a, b] = [this.tracks.get(fromId), this.tracks.get(toId)];
    if (!a || !b) {
      return fail(404, 'Morceau inconnu');
    }
    const onlyMine = (request.params.get('scope') ?? 'mine') === 'mine';
    const found: SetPath[] = this.between(this.data.paths, a, b)
      .map((places) => places.map((place) => this.data.tracks[place]))
      .filter((tracks) => !onlyMine || tracks.every((t) => this.isMine(t.id)))
      .map((tracks) => {
        const all = [a, ...tracks, b];
        const steps = all.slice(1).map((t, i) => this.step(all[i], t));
        return {
          tracks: tracks.map((t) => this.catalogTrack(t)),
          steps,
          score: Math.min(...steps.map((s) => s.score)),
        };
      });
    return ok(found);
  }

  /** Ce que cette table donne pour le couple a → b ; liste vide s'il n'y est pas. */
  private between<T>(rows: [number, number, T[]][], a: DemoTrack, b: DemoTrack): T[] {
    const [from, to] = [this.data.tracks.indexOf(a), this.data.tracks.indexOf(b)];
    return rows.find(([source, target]) => source === from && target === to)?.[2] ?? [];
  }

  /** Un enchaînement compatible et son score, lus dans la table. */
  private step(a: DemoTrack, b: DemoTrack): { transition: Transition; score: number } {
    return {
      transition: this.transition(a, b),
      score: this.pairs.get(`${a.id}>${b.id}`)?.score ?? 0,
    };
  }

  /** La vidéo du morceau, choisie à la main pour la vitrine. */
  private video(id: string): DemoResponse {
    const t = this.tracks.get(id);
    return t ? ok({ video_id: t.video_id, origin: 'manual' }) : fail(404, 'Morceau inconnu');
  }

  /** Met ou retire un morceau des favoris. */
  private favorite(id: string, on: boolean): DemoResponse {
    if (!this.tracks.has(id)) {
      return fail(404, 'Morceau inconnu');
    }
    if (on) {
      this.favorites.add(id);
    } else {
      this.favorites.delete(id);
    }
    return done();
  }
}
