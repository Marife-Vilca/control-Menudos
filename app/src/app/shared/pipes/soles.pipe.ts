import { Pipe, PipeTransform } from '@angular/core';

const formato = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1234.5 → "S/ 1,234.50" ; negativos → "-S/ 1,234.50" */
@Pipe({ name: 'soles' })
export class SolesPipe implements PipeTransform {
  transform(valor: number | string | null | undefined): string {
    if (valor === null || valor === undefined || valor === '') return '';
    const n = typeof valor === 'number' ? valor : Number(valor);
    if (!Number.isFinite(n)) return '';
    const texto = `S/ ${formato.format(Math.abs(n))}`;
    return n < 0 ? `-${texto}` : texto;
  }
}
