import { BloqueTicket, EstadoTicket, LineaTicket, TotalTicket, agrupar } from '../../shared/components/ticket-mano.component';
import { ddmm } from '../../shared/fechas';
import { plano, soles } from '../../shared/numeros';
import { Venta } from './mercado.service';

/** Pregunta antes de eliminar un ticket, avisando qué pasa con lo ya pagado. */
export function preguntaEliminar(id: number, monto: number, pagado: number): string {
  const base = `¿Eliminar el ticket #${id} de ${soles(monto)}? Se recalculan las deudas.`;
  return pagado > 0.004
    ? `${base}\n\nTiene ${soles(pagado)} ya pagado: pasa a las otras deudas del cliente. Si no tiene, queda anotado como pago a cuenta.`
    : base;
}

const kgTxt = (k: number | null) => (k && k > 0 ? `${k} kg` : '');

type VentaTicket = Pick<Venta, 'venta_lineas' | 'venta_descuentos' | 'pasaje'>;
export interface Pago { txt: string; monto: number }

const lineasDe = (ventas: VentaTicket[]): LineaTicket[] => ventas.flatMap((v) =>
  v.venta_lineas.map((l) => ({ monto: l.monto, txt: (l as { productos?: { nombre: string } | null }).productos?.nombre ?? l.descripcion ?? '', kg: kgTxt(l.kilos) })),
);
const suma = <T>(lista: T[], monto: (x: T) => number) => lista.reduce((a, x) => a + monto(x), 0);

const restas = (pagos: Pago[]): TotalTicket[] => pagos.map((p) => ({ txt: p.txt, monto: '−' + plano(p.monto), tipo: 'desc' }));

function estadoDe(total: number, pagado: number, metodo?: string): { debe: number; estado: EstadoTicket } {
  const debe = Math.max(0, Math.round((total - pagado) * 100) / 100);
  const estado: EstadoTicket = debe > 0.004
    ? { txt: 'Debe', sub: pagado > 0 ? '· pagó una parte' : '', monto: debe }
    : { txt: 'Pagado', sub: metodo ? '· ' + metodo : '', monto: 0 };
  return { debe, estado };
}

/** Arma el ticket de una venta (o de varias, sin separar por fecha). */
export function armarTicket(
  ventas: VentaTicket[],
  extra: { anterior?: number; pagos?: Pago[]; metodo?: string } = {},
) {
  const lineas = lineasDe(ventas);
  const subtotal = suma(lineas, (l) => l.monto);
  const pasaje = suma(ventas, (v) => v.pasaje);
  const descs = ventas.flatMap((v) => v.venta_descuentos);
  const anterior = extra.anterior ?? 0;
  const pagos = extra.pagos ?? [];
  const total = subtotal + pasaje - suma(descs, (d) => d.monto) + anterior;
  const totales: TotalTicket[] = [{ txt: '', monto: plano(subtotal), tipo: 'suma' }];
  if (pasaje > 0) totales.push({ txt: 'pasaje', monto: plano(pasaje) });
  for (const d of descs) totales.push({ txt: d.texto || 'descuento', monto: '−' + plano(d.monto), tipo: 'desc' });
  if (anterior > 0) totales.push({ txt: 'anterior', monto: plano(anterior) });
  totales.push({ txt: '', monto: plano(total), tipo: 'fuerte' }, ...restas(pagos));
  return { grupos: agrupar(lineas), totales, total, bloques: [] as BloqueTicket[], ...estadoDe(total, suma(pagos, (p) => p.monto), extra.metodo) };
}

/**
 * Cuenta semanal en un solo ticket: cada fecha con lo que llevó y el total que va sumando.
 * El "anterior" (deuda de antes de la semana) se suma después del primer día.
 */
export function armarTicketSemanal(
  ventas: (VentaTicket & Pick<Venta, 'fecha'>)[],
  extra: { anterior?: number; pagos?: Pago[] } = {},
) {
  const anterior = extra.anterior ?? 0;
  const pagos = extra.pagos ?? [];
  const fechas = [...new Set(ventas.map((v) => v.fecha))].sort();
  let acumulado = 0;

  const bloques: BloqueTicket[] = fechas.map((fecha, i) => {
    const delDia = ventas.filter((v) => v.fecha === fecha);
    const lineas = [
      ...lineasDe(delDia),
      ...delDia.filter((v) => v.pasaje > 0).map((v) => ({ monto: v.pasaje, txt: 'pasaje' })),
      ...delDia.flatMap((v) => v.venta_descuentos).map((d) => ({ monto: -d.monto, txt: d.texto || 'descuento' })),
    ];
    const delDiaTotal = suma(lineas, (l) => l.monto);
    const conAnterior = i === 0 && anterior > 0;
    acumulado += delDiaTotal + (conAnterior ? anterior : 0);

    const ultimo = i === fechas.length - 1;
    const totales: TotalTicket[] = conAnterior
      ? [{ txt: '', monto: plano(delDiaTotal), tipo: 'suma' }, { txt: 'anterior', monto: plano(anterior) }]
      : [];
    totales.push({ txt: ultimo ? 'TOTAL' : '', monto: plano(acumulado), tipo: ultimo ? 'fuerte' : 'suma' });
    return { fecha: ddmm(fecha), grupos: agrupar(lineas), totales };
  });

  const totales: TotalTicket[] = !fechas.length
    ? [{ txt: 'anterior', monto: plano(anterior) }, { txt: 'TOTAL', monto: plano(anterior), tipo: 'fuerte' }]
    : [];
  const total = fechas.length ? acumulado : anterior;
  totales.push(...restas(pagos));
  return { grupos: [] as ReturnType<typeof agrupar>, totales, total, bloques, ...estadoDe(total, suma(pagos, (p) => p.monto)) };
}
