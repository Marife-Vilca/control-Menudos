import { DiaCamal } from './camal.service';
import { agruparPorFecha } from './dias-por-fecha';

const dia = (id: number, fecha: string) => ({ id, fecha }) as DiaCamal;

describe('agruparPorFecha', () => {
  it('separa por fecha, la más nueva primero', () => {
    const grupos = agruparPorFecha([dia(1, '2026-12-23'), dia(2, '2026-12-25'), dia(3, '2026-12-23')]);
    expect(grupos.map((g) => [g.fecha, g.dias.map((d) => d.id)])).toEqual([
      ['2026-12-25', [2]],
      ['2026-12-23', [1, 3]],
    ]);
  });
});
