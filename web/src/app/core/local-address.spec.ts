import { betterLocalAddress } from './local-address';

describe('betterLocalAddress', () => {
  it('mène de 127.0.0.1 à localhost, sur la même page', () => {
    expect(betterLocalAddress('http://127.0.0.1:4200/explore?source=a#b')).toBe(
      'http://localhost:4200/explore?source=a#b',
    );
  });

  it('laisse les autres adresses', () => {
    expect(betterLocalAddress('http://localhost:4200/')).toBeNull();
    expect(betterLocalAddress('https://mixin.example/127.0.0.1')).toBeNull();
  });
});
