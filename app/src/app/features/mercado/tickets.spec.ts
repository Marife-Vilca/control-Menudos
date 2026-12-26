import { describe, expect, it } from 'vitest';
import { armarTicketSemanal } from './tickets';

const venta = (fecha: string, lineas: [string, number][]) => ({
  fecha,
  pasaje: 0,
  venta_descuentos: [],
  venta_lineas: lineas.map(([descripcion, monto]) => ({ producto_id: null, descripcion, kilos: null, precio_kg: null, monto })),
});

const semana = [
  venta('2026-12-24', [['hígado', 87.9], ['corazón', 95.3]]),
  venta('2026-12-22', [['hígado', 41], ['chunchuli', 57]]),
];

describe('ticket semanal', () => {
  it('separa por fecha y suma el anterior después del primer día', () => {
    const t = armarTicketSemanal(semana, { anterior: 93.2 });
    expect(t.bloques.map((b) => b.fecha)).toEqual(['22/12', '24/12']);
    expect(t.bloques[0].totales.map((x) => x.monto)).toEqual(['98.00', '93.20', '191.20']);
    expect(t.bloques[1].totales.map((x) => [x.txt, x.monto])).toEqual([['TOTAL', '374.40']]);
    expect(t.debe).toBe(374.4);
  });

  it('descuenta los pagos del total', () => {
    expect(armarTicketSemanal(semana, { pagos: [{ txt: 'pagó', monto: 200 }] }).debe).toBe(81.2);
  });

  it('muestra solo lo anterior si no compró en la semana', () => {
    const t = armarTicketSemanal([], { anterior: 50 });
    expect(t.bloques).toEqual([]);
    expect(t.debe).toBe(50);
  });
});
