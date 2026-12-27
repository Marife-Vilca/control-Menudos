import { Injectable, inject } from '@angular/core';
import { AvisosService } from '../../core/avisos.service';
import { SupabaseService } from '../../core/supabase.service';
import { soles } from '../../shared/numeros';
import { Anotacion, PagoCamal } from './cobros-camal';

@Injectable({ providedIn: 'root' })
export class CobrosService {
  private readonly supabase = inject(SupabaseService);
  private readonly avisos = inject(AvisosService);

  async cobrar(clienteId: number, monto: number, metodo: 'efectivo' | 'yape', deuda: number): Promise<boolean> {
    if (monto > deuda + 0.004) {
      this.avisos.error(`Pagó más de lo que debe (debe ${soles(deuda)}).`);
      return false;
    }
    const r = await this.supabase.client.rpc('cobrar_camal', { p_cliente: clienteId, p_monto: monto, p_metodo: metodo });
    if (r.error) {
      this.avisos.error(r.error.message);
      return false;
    }
    this.avisos.ok(`Pago de ${soles(monto)} anotado. Queda ${soles(Number(r.data))}.`);
    return true;
  }

  async borrar(a: Anotacion): Promise<boolean> {
    if (!confirm(`¿Borrar el pago de ${soles(a.monto)} de ${a.cliente}? La deuda regresa.`)) return false;
    const r = await this.supabase.client.rpc('borrar_pago_camal', { p_pago: a.id });
    if (r.error) {
      this.avisos.error(r.error.message);
      return false;
    }
    this.avisos.ok('Pago borrado. La deuda regresó.');
    return true;
  }

  async pagos(desde: string, hasta: string, clienteId?: number): Promise<PagoCamal[]> {
    let q = this.supabase.client
      .from('pagos_clientes')
      .select('id, cliente_id, fecha, monto, metodo, recibido_por, created_at, clientes(nombre), ventas(origen)')
      .in('recibido_por', ['camal', 'especial'])
      .gte('fecha', desde)
      .lte('fecha', hasta);
    if (clienteId) q = q.eq('cliente_id', clienteId);
    const r = await q;
    if (r.error) {
      this.avisos.error('No se pudieron cargar los pagos.');
      return [];
    }
    return (r.data as unknown as PagoCamal[]).map((p) => ({ ...p, monto: Number(p.monto) }));
  }
}
