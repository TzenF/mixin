import { hueOf, irisGradient, keyColor, mainHue, placeAngle } from './iris';

describe('iris', () => {
  it('donne des teintes voisines aux tonalités voisines, y compris de 12 à 1', () => {
    expect(hueOf('1A')).toBe(165);
    expect(hueOf('12A')).toBe(195);
    expect(hueOf('8A')).toBe(hueOf('8B'));
    expect(keyColor('8B')).not.toBe(keyColor('8A')); // la majeure est plus claire
    expect(hueOf(null)).toBeNull();
  });

  it('place chaque morceau autour du disque, avec un espace en haut', () => {
    expect([placeAngle(0, 2), placeAngle(1, 2)]).toEqual([92, 268]);
    expect(irisGradient(['8A', null])).toBe(
      `conic-gradient(${keyColor('8A')} 0deg, ${keyColor('8A')} 92.0deg, ${keyColor(null)} 268.0deg, ${keyColor('8A')} 360deg)`,
    );
  });

  it('échantillonne un très long set et accepte un set vide', () => {
    expect(irisGradient(Array<string>(558).fill('8A')).split('deg').length).toBeLessThan(200);
    expect(irisGradient([])).toContain('conic-gradient(');
  });

  it('trouve la teinte la plus jouée', () => {
    expect(mainHue(['8A', '8B', '3A', null])).toBe(hueOf('8A'));
    expect(mainHue([null])).toBeNull();
  });
});
