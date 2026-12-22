import { SolesPipe } from './soles.pipe';

describe('SolesPipe', () => {
  const pipe = new SolesPipe();

  it('formatea miles y dos decimales', () => {
    expect(pipe.transform(1234.5)).toBe('S/ 1,234.50');
  });

  it('acepta texto y negativos', () => {
    expect(pipe.transform('-20')).toBe('-S/ 20.00');
  });

  it('devuelve vacío para valores no numéricos', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform('abc')).toBe('');
  });
});
