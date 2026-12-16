import { ActivatedRouteSnapshot, Route, convertToParamMap } from '@angular/router';
import { ParamAwareReuseStrategy, RECREATE_ON_PARAMS } from './route-reuse';

/** Faux instantané de route : la configuration et les paramètres suffisent à la règle. */
function snapshot(routeConfig: Route, params: Record<string, string>): ActivatedRouteSnapshot {
  return { routeConfig, paramMap: convertToParamMap(params) } as unknown as ActivatedRouteSnapshot;
}

describe('ParamAwareReuseStrategy', () => {
  const strategy = new ParamAwareReuseStrategy();
  const set: Route = { path: 'playlists/:playlistId', data: { [RECREATE_ON_PARAMS]: true } };
  const suggestions: Route = { path: 'suggestions/:trackId' };

  it("recrée la page d'un set quand on passe à un autre set", () => {
    const from = snapshot(set, { playlistId: 'a' });
    expect(strategy.shouldReuseRoute(snapshot(set, { playlistId: 'b' }), from)).toBe(false);
    expect(strategy.shouldReuseRoute(snapshot(set, { playlistId: 'a' }), from)).toBe(true);
  });

  it('garde la réutilisation habituelle pour les autres pages', () => {
    const from = snapshot(suggestions, { trackId: 'a' });
    expect(strategy.shouldReuseRoute(snapshot(suggestions, { trackId: 'b' }), from)).toBe(true);
    expect(strategy.shouldReuseRoute(snapshot(set, { playlistId: 'a' }), from)).toBe(false);
  });
});
