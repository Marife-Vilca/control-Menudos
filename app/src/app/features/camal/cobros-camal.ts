/** Quién recibió el dinero. */
export type Receptor = 'camal' | 'especial' | 'mercado';

export interface PagoCamal {
  id: number;
  cliente_id: number;
  fecha: string;
  monto: number;
  metodo: string;
  recibido_por: Receptor | null;
  created_at: string;
  clientes: { nombre: string } | null;
  ventas: { origen: string } | null;
}

export interface Anotacion {
  id: number;
  cliente: string;
  fecha: string;
  monto: number;
  metodo: string;
  delCamal: boolean;
}

export function anotaciones(pagos: readonly PagoCamal[]): Anotacion[] {
  const mapa = new Map<string, Anotacion>();
  for (const p of pagos) {
    const delCamal = p.recibido_por === 'camal';
    if (!delCamal && !(p.recibido_por === 'especial' && p.ventas?.origen === 'camal')) continue;
    const clave = `${p.cliente_id}|${p.created_at}|${p.metodo}|${p.recibido_por}`;
    const previa = mapa.get(clave);
    if (previa) previa.monto = Math.round((previa.monto + p.monto) * 100) / 100;
    else mapa.set(clave, { id: p.id, cliente: p.clientes?.nombre ?? 'Cliente', fecha: p.fecha, monto: p.monto, metodo: p.metodo, delCamal });
  }
  return [...mapa.values()].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
}

export function totales(lista: readonly Anotacion[]) {
  const suma = (filtro: (a: Anotacion) => boolean) => lista.filter(filtro).reduce((t, a) => t + a.monto, 0);
  return {
    efectivo: suma((a) => a.delCamal && a.metodo === 'efectivo'),
    yape: suma((a) => a.delCamal && a.metodo === 'yape'),
    especial: suma((a) => !a.delCamal),
  };
}
