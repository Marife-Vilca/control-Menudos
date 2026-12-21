import { CamalService } from '../camal/camal.service';
import { MercadoService } from '../mercado/mercado.service';
import { Datos } from './finanzas';

/** Trae todo lo necesario para las cuentas de Admin en un rango. */
export async function cargarDatos(m: MercadoService, c: CamalService, desde: string, hasta: string): Promise<Datos> {
  const [ventas, gastos, jornadas, gastosCamal, dias] = await Promise.all([
    m.ventas(desde, hasta), m.gastos(desde, hasta), c.jornadas(desde, hasta), c.gastos(desde, hasta), c.dias(desde, hasta),
  ]);
  return { ventas, gastos, jornadas, gastosCamal, dias };
}
