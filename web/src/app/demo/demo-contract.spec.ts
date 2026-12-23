import type { PlaylistDetail } from '../core/api/playlist.service';
import apiShapes from './api-shapes.json';
import { DemoServer } from './demo-server';
import { DEMO_TEST_DATA } from './demo-test-data';

/** Extrait d'un schéma OpenAPI : ce qui décrit la forme d'une valeur. */
interface Shape {
  $ref?: string;
  anyOf?: Shape[];
  type?: string;
  enum?: unknown[];
  const?: unknown;
  items?: Shape;
  properties?: Record<string, Shape>;
  required?: string[];
  additionalProperties?: Shape | boolean;
}

/** Réponse réussie d'une route : son code et son corps (null : vide). */
interface RouteShape {
  status: number;
  body: Shape | null;
}

const ROUTES = apiShapes.routes as Record<string, RouteShape>;
const MODELS = apiShapes.models as Record<string, Shape>;

/** Vrai si la valeur est du type JSON annoncé. */
function hasType(value: unknown, type: string): boolean {
  switch (type) {
    case 'null':
      return value === null;
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'integer':
      return Number.isInteger(value);
    default:
      return typeof value === type;
  }
}

/** Écarts entre une valeur et la forme annoncée par l'API, chacun avec son chemin ; vide si tout correspond. */
function mismatches(value: unknown, shape: Shape, path = 'corps'): string[] {
  if (shape.$ref) {
    return mismatches(value, MODELS[shape.$ref.split('/').at(-1)!], path);
  }
  if (shape.anyOf) {
    const attempts = shape.anyOf.map((option) => mismatches(value, option, path));
    // Le plus proche des choix : pour un modèle facultatif, le détail de ses champs plutôt que « pas null ».
    return attempts.find((found) => found.length === 0) ?? attempts[0];
  }
  if (shape.type && !hasType(value, shape.type)) {
    return [`${path} : ${JSON.stringify(value)} au lieu de ${shape.type}`];
  }
  if (shape.enum && !shape.enum.includes(value)) {
    return [`${path} : ${JSON.stringify(value)} n'est pas une valeur prévue`];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => mismatches(item, shape.items ?? {}, `${path}[${i}]`));
  }
  if (typeof value !== 'object' || value === null) {
    return [];
  }
  const known = shape.properties ?? {};
  const missing = (shape.required ?? []).filter((name) => !(name in value));
  return [
    ...missing.map((name) => `${path}.${name} : manque`),
    ...Object.entries(value).flatMap(([name, field]) => {
      if (name in known) {
        return mismatches(field, known[name], `${path}.${name}`);
      }
      return typeof shape.additionalProperties === 'object'
        ? mismatches(field, shape.additionalProperties, `${path}.${name}`)
        : [`${path}.${name} : inconnu de l'API`];
    }),
  ];
}

/** Routes propres à la démo : l'API ne les a pas. */
const DEMO_ONLY = ['POST /demo', 'POST /demo/reset'];

/** Un appel par route imitée ; `SET` et `ITEM` sont remplacés par le set de la démo et son premier élément. */
const CALLS: [route: string, path: string, body?: unknown, params?: Record<string, string>][] = [
  ['GET /auth/me', '/auth/me'],
  ['GET /health', '/health'],
  ['GET /transitions/ratings/count', '/transitions/ratings/count'],
  ['GET /playlists', '/playlists'],
  ['GET /playlists/keys', '/playlists/keys'],
  ['POST /playlists', '/playlists', { name: 'Nouveau' }],
  ['GET /playlists/{playlist_id}', '/playlists/SET'],
  ['PATCH /playlists/{playlist_id}', '/playlists/SET', { slot_minutes: 60 }],
  ['POST /playlists/{playlist_id}/items', '/playlists/SET/items', { track_id: 'demo-03' }],
  [
    'POST /playlists/{playlist_id}/items/batch',
    '/playlists/SET/items/batch',
    { track_ids: ['demo-03'], position: 1 },
  ],
  ['GET /playlists/{playlist_id}', '/playlists/SET'], // avec de quoi annuler
  ['POST /playlists/{playlist_id}/undo', '/playlists/SET/undo'],
  ['POST /playlists/{playlist_id}/undo', '/playlists/SET/undo'],
  ['POST /playlists/{playlist_id}/copy', '/playlists/SET/copy'],
  ['DELETE /playlists/{playlist_id}/items/{item_id}', '/playlists/SET/items/ITEM'],
  ['POST /playlists/{playlist_id}/items/remove', '/playlists/SET/items/remove', { item_ids: [] }],
  ['PUT /playlists/{playlist_id}/order', '/playlists/SET/order'],
  ['GET /tracks', '/tracks', null, { scope: 'all' }],
  ['GET /tracks', '/tracks', null, { fits: 'SET', scope: 'all' }],
  ['GET /tracks/library-map', '/tracks/library-map'],
  ['GET /tracks/{track_id}', '/tracks/demo-01'],
  ['GET /tracks/{track_id}/suggestions', '/tracks/demo-01/suggestions'],
  ['GET /tracks/{from_id}/bridges/{to_id}', '/tracks/demo-03/bridges/demo-02'],
  ['GET /tracks/{from_id}/paths/{to_id}', '/tracks/demo-02/paths/demo-03'],
  ['GET /tracks/{track_id}/video', '/tracks/demo-01/video'],
  ['PUT /tracks/{track_id}/favorite', '/tracks/demo-01/favorite'],
  ['DELETE /tracks/{track_id}/favorite', '/tracks/demo-01/favorite'],
  ['DELETE /playlists/{playlist_id}', '/playlists/SET'],
  ['POST /auth/logout', '/auth/logout'],
];

/** Le faux serveur de la démo répond avec les champs, les types et les codes de la vraie API. */
describe('Contrat entre la démo et l’API', () => {
  it('chaque réponse de la démo a la forme annoncée par l’API', () => {
    // Un chemin en plus des données de test : sans lui, sa route ne répondrait qu'une liste vide.
    const server = new DemoServer({ ...DEMO_TEST_DATA, paths: [[1, 2, [[0]]]] });
    const set = 'demo-set-2';
    /** Éléments du set à ce moment. */
    const items = (): number[] => {
      const params = { get: () => null };
      const detail = server.handle({
        method: 'GET',
        path: `/playlists/${set}`,
        params,
        body: null,
      });
      return (detail.body as PlaylistDetail).items.map((item) => item.item_id);
    };

    const problems: string[] = [];
    for (const [route, template, payload = null, params = {}] of CALLS) {
      const ids = template.includes('SET') ? items() : [];
      const path = template.replace('SET', set).replace('ITEM', String(ids[0]));
      const body =
        route === 'PUT /playlists/{playlist_id}/order' ? { item_ids: [...ids].reverse() } : payload;
      const answer = server.handle({
        method: route.split(' ')[0],
        path,
        params: { get: (name) => params[name]?.replace('SET', set) ?? null },
        body,
      });
      const { status, body: shape } = ROUTES[route];
      if (answer.status !== status) {
        problems.push(`${route} : code ${answer.status} au lieu de ${status}`);
      }
      const found = mismatches(answer.body, shape ?? { type: 'null' });
      problems.push(...found.map((problem) => `${route} : ${problem}`));
    }
    expect(problems).toEqual([]);
  });

  it('chaque route imitée est comparée à l’API', () => {
    const paths = [
      ...CALLS.map(([route, path]) => `${route.split(' ')[0]} ${path.replace('ITEM', '1')}`),
      ...DEMO_ONLY,
    ];
    const forgotten = new DemoServer(DEMO_TEST_DATA)['routes'].filter(
      ([method, pattern]) =>
        !paths.some((p) => p.startsWith(`${method} `) && pattern.test(p.split(' ')[1])),
    );
    expect(forgotten.map(([method, pattern]) => `${method} ${pattern.source}`)).toEqual([]);
  });

  it('voit un champ renommé, manquant ou d’un autre type', () => {
    const shape: Shape = { $ref: '#/components/schemas/AddedItem' };
    expect(mismatches({ item_id: 1, position: 0 }, shape)).toEqual([]);
    expect(mismatches({ item_id: '1', place: 0 }, shape)).toEqual([
      'corps.position : manque',
      'corps.item_id : "1" au lieu de integer',
      "corps.place : inconnu de l'API",
    ]);
  });
});
