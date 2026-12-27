import { movimientosCaja } from './caja-movimientos';
import { PagoCliente } from './mercado.service';

const pago = (monto: number, recibido_por: string | null) =>
  ({ monto, metodo: 'efectivo', recibido_por }) as PagoCliente;

describe('movimientosCaja', () => {
  it('no cuenta el efectivo que recibió el Camal', () => {
    const movs = movimientosCaja({
      ventas: [], gastos: [], compras: [], pagosProveedores: [],
      pagos: [pago(100, 'camal'), pago(30, 'especial'), pago(20, null)],
    });
    expect(movs.find((m) => m.txt.startsWith('Cobros'))?.monto).toBe(50);
  });
});
