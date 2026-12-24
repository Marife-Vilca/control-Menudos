
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function aISO(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dia = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${dia}`;
}

export function deISO(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export const hoyISO = (): string => aISO(new Date());

export function sumarDias(iso: string, n: number): string {
  const d = deISO(iso);
  d.setDate(d.getDate() + n);
  return aISO(d);
}

/** Lunes de la semana de esa fecha. */
export function lunesDe(iso: string): string {
  const d = deISO(iso);
  const dif = (d.getDay() + 6) % 7;
  return sumarDias(iso, -dif);
}

/** Días en que arranca cada ciclo (0 = domingo). */
export const CICLO_CAMAL = [1, 3, 5]; // lun–mar, mié–jue, vie–sáb
export const CICLO_MERCADO = [2, 4, 6]; // mar–mié, jue–vie, sáb–dom

/** Ciclo en curso: desde el último día de inicio hasta su pareja (o hasta hoy si cae después). */
export function cicloDe(iso: string, diasInicio: readonly number[]): { desde: string; texto: string } {
  let desde = iso;
  while (!diasInicio.includes(deISO(desde).getDay())) desde = sumarDias(desde, -1);
  const pareja = sumarDias(desde, 1);
  const hasta = iso > pareja ? iso : pareja;
  const dia = (x: string) => DIAS[deISO(x).getDay()].slice(0, 3);
  return { desde, texto: `${dia(desde)}–${dia(hasta)}` };
}

export function inicioMes(iso: string): string {
  return iso.slice(0, 8) + '01';
}

export function finMes(iso: string): string {
  const d = deISO(inicioMes(iso));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return aISO(d);
}

/** "21/12" */
export function ddmm(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/** "Lun 21/12" */
export function diaCorto(iso: string): string {
  return `${DIAS[deISO(iso).getDay()].slice(0, 3)} ${ddmm(iso)}`;
}

/** "Lunes 21/12" */
export function diaLargo(iso: string): string {
  return `${DIAS[deISO(iso).getDay()]} ${ddmm(iso)}`;
}

/** "Semana del 21 al 26 de diciembre" (lunes a sábado) */
export function textoSemana(lunes: string): string {
  const sab = sumarDias(lunes, 5);
  const mes = MESES[deISO(sab).getMonth()];
  return `Semana del ${Number(lunes.slice(8, 10))} al ${Number(sab.slice(8, 10))} de ${mes}`;
}

/** "Diciembre 2026" */
export function textoMes(iso: string): string {
  const d = deISO(iso);
  const mes = MESES[d.getMonth()];
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${d.getFullYear()}`;
}
