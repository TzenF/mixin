import { breakable, titleSize } from './set-title';

describe('titre d’un set', () => {
  it('écrit un nom court plus grand qu’un nom long', () => {
    const max = (css: string) => Number(/([\d.]+)rem\)\)$/.exec(css)?.[1]);
    expect(max(titleSize('fr'))).toBeGreaterThan(max(titleSize('multi-genre/rotate')));
  });

  it('laisse passer à la ligne après une barre oblique', () => {
    expect(breakable('dancehall/urbain')).toBe('dancehall/​urbain');
  });
});
