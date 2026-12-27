import { DiaCamal } from './camal.service';

export interface GrupoFecha { fecha: string; dias: DiaCamal[] }

export function agruparPorFecha(dias: readonly DiaCamal[]): GrupoFecha[] {
  const mapa = new Map<string, DiaCamal[]>();
  for (const d of dias) mapa.set(d.fecha, [...(mapa.get(d.fecha) ?? []), d]);
  return [...mapa]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([fecha, lista]) => ({ fecha, dias: lista }));
}
