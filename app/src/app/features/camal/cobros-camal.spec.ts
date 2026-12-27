import { PagoCamal, anotaciones, totales } from './cobros-camal';

const pago = (id: number, monto: number, extra: Partial<PagoCamal> = {}): PagoCamal => ({
  id, cliente_id: 1, fecha: '2026-12-27', monto, metodo: 'efectivo', recibido_por: 'camal',
  created_at: 't1', clientes: { nombre: 'Cristina' }, ventas: { origen: 'camal' }, ...extra,
});

describe('cobros del camal', () => {
  it('junta un pago repartido y separa por quién lo recibió', () => {
    const lista = anotaciones([
      pago(1, 600), pago(2, 400),
      pago(3, 200, { metodo: 'yape', created_at: 't2' }),
      pago(4, 50, { recibido_por: 'especial', created_at: 't3' }),
      pago(5, 999, { recibido_por: 'mercado', created_at: 't4' }),
    ]);
    expect(lista.map((a) => a.monto)).toEqual([50, 200, 1000]);
    expect(totales(lista)).toEqual({ efectivo: 1000, yape: 200, especial: 50 });
  });
});
