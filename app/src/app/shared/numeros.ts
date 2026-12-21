const f2 = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 1234.5 → "S/ 1,234.50" */
export const soles = (n: number): string => `${n < 0 ? '-' : ''}S/ ${f2.format(Math.abs(n))}`;
/** 1234.5 → "S/ 1,235" */
export const solesRedondo = (n: number): string => `S/ ${f0.format(n)}`;
/** 1234.5 → "1,234.50" */
export const plano = (n: number): string => f2.format(n);

/** Lee "1,5" o "1.5" como número; vacío o inválido → null. */
export function leerNumero(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined) return null;
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null;
  const limpio = texto.trim().replace(',', '.');
  if (!limpio) return null;
  const n = Number(limpio);
  return Number.isFinite(n) ? n : null;
}

const FRACCION: Record<number, string[]> = { 2: ['', '½'], 3: ['', '⅓', '⅔'] };

/** Piezas en fracciones: 1.5 con partes 2 → "1½"; 0.333 con partes 3 → "⅓". */
export function fraccion(x: number, partes: number): string {
  if (partes <= 1) return String(Math.round(x));
  const k = Math.round(Math.abs(x) * partes);
  const entero = Math.floor(k / partes);
  const resto = k % partes;
  const signo = x < 0 ? '-' : '';
  return resto ? `${signo}${entero || ''}${FRACCION[partes][resto]}` : `${signo}${entero}`;
}
