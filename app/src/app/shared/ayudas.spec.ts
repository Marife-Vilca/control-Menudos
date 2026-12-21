import { describe, expect, it } from 'vitest';
import { diaCorto, lunesDe, sumarDias, textoSemana } from './fechas';
import { fraccion, leerNumero } from './numeros';
import { costoDia, DiaCamal } from '../features/camal/camal.service';

describe('fechas', () => {
  it('lunes de la semana', () => {
    expect(lunesDe('2026-12-21')).toBe('2026-12-21');
    expect(lunesDe('2026-12-27')).toBe('2026-12-21');
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('textos', () => {
    expect(diaCorto('2026-12-21')).toBe('Lun 21/12');
    expect(textoSemana('2026-12-21')).toBe('Semana del 21 al 26 de diciembre');
  });
});

describe('números', () => {
  it('lee comas y vacíos', () => {
    expect(leerNumero('1,5')).toBe(1.5);
    expect(leerNumero('  ')).toBeNull();
  });
  it('fracciones', () => {
    expect(fraccion(1.5, 2)).toBe('1½');
    expect(fraccion(1 / 3, 3)).toBe('⅓');
    expect(fraccion(2, 3)).toBe('2');
  });
});

describe('costo de un día', () => {
  it('kilos × precio + agua + lavador, sin peso no suma kilos', () => {
    const d = {
      precio_kg: 2, agua_por_menudo: 1, tiene_lavador: true, tarifa_lavador: 3,
      menudos: [{ peso_kg: 10 }, { peso_kg: null }],
    } as unknown as DiaCamal;
    const c = costoDia(d);
    expect(c.total).toBe(20 + 2 + 6);
    expect(c.sinPeso).toBe(1);
  });
});
