import { costoDia, DiaCamal, GastoCamal, Jornada } from '../camal/camal.service';
import { Gasto, Venta } from '../mercado/mercado.service';

export interface Datos { ventas: Venta[]; gastos: Gasto[]; jornadas: Jornada[]; gastosCamal: GastoCamal[]; dias: DiaCamal[] }

const en = <T extends { fecha: string }>(xs: T[], d: string, h: string) => xs.filter((x) => x.fecha >= d && x.fecha <= h);

/** La cuenta del negocio en un rango: lo vendido menos el camal y los gastos (la casa va aparte). */
export function cuenta(datos: Datos, desde: string, hasta: string) {
  const v = en(datos.ventas, desde, hasta);
  const mercado = v.filter((x) => x.origen === 'mercado').reduce((a, x) => a + x.total, 0);
  const camalV = v.filter((x) => x.origen === 'camal').reduce((a, x) => a + x.total, 0);
  const dias = en(datos.dias, desde, hasta).map(costoDia);
  const menudos = dias.reduce((a, c) => a + c.menudos, 0);
  const agua = dias.reduce((a, c) => a + c.agua + c.lavador, 0);
  const sinPeso = dias.reduce((a, c) => a + c.sinPeso, 0);
  const lavado = en(datos.jornadas, desde, hasta).reduce((a, j) => a + j.menudos * j.tarifa, 0);
  const gc = en(datos.gastosCamal, desde, hasta);
  const movilidad = gc.filter((g) => g.tipo === 'movilidad' || g.tipo === 'flete').reduce((a, g) => a + g.monto, 0);
  const descarne = gc.filter((g) => g.tipo !== 'movilidad' && g.tipo !== 'flete').reduce((a, g) => a + g.monto, 0);
  const g = en(datos.gastos, desde, hasta);
  const negocio = g.filter((x) => x.categoria === 'negocio').reduce((a, x) => a + x.monto, 0);
  const casa = g.filter((x) => x.categoria === 'casa').reduce((a, x) => a + x.monto, 0);
  const ganancia = mercado + camalV - menudos - agua - lavado - movilidad - descarne - negocio;
  return {
    mercado, camalV, vendido: mercado + camalV, menudos, agua, lavado, movilidad, descarne, negocio, casa, sinPeso, ganancia,
    camalGastos: lavado + movilidad + descarne,
    lineas: [
      { txt: 'Ventas del mercado', monto: mercado }, { txt: 'Ventas del camal', monto: camalV },
      { txt: '− Menudos (kilos × precio)', monto: -menudos }, { txt: '− Agua y lavador del proveedor', monto: -agua },
      { txt: '− Lavado', monto: -lavado }, { txt: '− Movilidad', monto: -movilidad }, { txt: '− Descarne', monto: -descarne },
      { txt: '− Gastos del negocio', monto: -negocio },
    ],
  };
}

/** Faltante escrito al cerrar la caja ("Faltan S/ 3.00."). */
export function faltanteCaja(nota: string | null): number {
  const m = /Faltan S\/ ([\d,]+\.\d{2})/.exec(nota ?? '');
  return m ? Number(m[1].replace(/,/g, '')) : 0;
}
