import { Compra, Gasto, PagoCliente, PagoProveedor, Venta } from './mercado.service';

export interface Movimiento { txt: string; monto: number }

export interface DatosCaja {
  ventas: Venta[];
  pagos: PagoCliente[];
  gastos: Gasto[];
  compras: Compra[];
  pagosProveedores: PagoProveedor[];
}

const enEfectivo = <T extends { metodo: string }>(x: T) => x.metodo === 'efectivo';
const suma = <T>(lista: T[], monto: (x: T) => number) => lista.reduce((a, x) => a + monto(x), 0);

/** Lo que entró (+) y salió (−) de la caja. Los datos deben ser de un solo día. */
export function movimientosCaja(d: DatosCaja): Movimiento[] {
  const ventas = d.ventas.filter(enEfectivo);
  return [
    { txt: 'Ventas por menor (efectivo)', monto: suma(ventas.filter((v) => v.tipo === 'menor'), (v) => v.pagado) },
    { txt: 'Ventas por mayor (efectivo)', monto: suma(ventas.filter((v) => v.tipo === 'mayor'), (v) => v.pagado) },
    { txt: 'Cobros de deudas (efectivo)', monto: suma(d.pagos.filter(enEfectivo), (p) => p.monto) },
    { txt: 'Gastos', monto: -suma(d.gastos, (g) => g.monto) },
    {
      txt: 'Pagos a proveedores (efectivo)',
      monto: -(suma(d.compras.filter(enEfectivo), (c) => c.pagado) + suma(d.pagosProveedores.filter(enEfectivo), (p) => p.monto)),
    },
  ];
}
