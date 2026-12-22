import { EstadoTicket, LineaTicket, TotalTicket, agrupar } from '../../shared/components/ticket-mano.component';
import { plano } from '../../shared/numeros';
import { Venta } from './mercado.service';

const kgTxt = (k: number | null) => (k && k > 0 ? `${k} kg` : '');

/** Arma el ticket de una o varias ventas (cuenta del día o semanal). */
export function armarTicket(
  ventas: Pick<Venta, 'venta_lineas' | 'venta_descuentos' | 'pasaje'>[],
  extra: { anterior?: number; pagos?: { txt: string; monto: number }[]; metodo?: string } = {},
) {
  const lineas: LineaTicket[] = ventas.flatMap((v) =>
    v.venta_lineas.map((l) => ({ monto: l.monto, txt: (l as { productos?: { nombre: string } | null }).productos?.nombre ?? l.descripcion ?? '', kg: kgTxt(l.kilos) })),
  );
  const subtotal = lineas.reduce((a, l) => a + l.monto, 0);
  const pasaje = ventas.reduce((a, v) => a + v.pasaje, 0);
  const descs = ventas.flatMap((v) => v.venta_descuentos);
  const anterior = extra.anterior ?? 0;
  const pagos = extra.pagos ?? [];
  const total = subtotal + pasaje - descs.reduce((a, d) => a + d.monto, 0) + anterior;
  const pagado = pagos.reduce((a, p) => a + p.monto, 0);
  const totales: TotalTicket[] = [{ txt: '', monto: plano(subtotal), tipo: 'suma' }];
  if (pasaje > 0) totales.push({ txt: 'pasaje', monto: plano(pasaje) });
  for (const d of descs) totales.push({ txt: d.texto || 'descuento', monto: '−' + plano(d.monto), tipo: 'desc' });
  if (anterior > 0) totales.push({ txt: 'anterior', monto: plano(anterior) });
  totales.push({ txt: '', monto: plano(total), tipo: 'fuerte' });
  for (const p of pagos) totales.push({ txt: p.txt, monto: '−' + plano(p.monto), tipo: 'desc' });
  const debe = Math.max(0, total - pagado);
  const estado: EstadoTicket = debe > 0.004
    ? { txt: 'Debe', sub: pagado > 0 ? '· pagó una parte' : '', monto: debe }
    : { txt: 'Pagado', sub: extra.metodo ? '· ' + extra.metodo : '', monto: 0 };
  return { grupos: agrupar(lineas), totales, estado, total, debe };
}
