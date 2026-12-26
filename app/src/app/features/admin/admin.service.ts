import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../../core/supabase.service';
import { aNumeros } from '../mercado/mercado.service';

export interface Movimiento {
  id: number; fecha: string; user_id: string | null; rol: string | null; tabla: string; registro: string | null;
  accion: 'creado' | 'editado' | 'borrado'; antes: Record<string, unknown> | null; despues: Record<string, unknown> | null;
}
export interface CanastaConfig { anio: number; tope_grande: number; costo_grande: number; costo_normal: number }
export interface Canasta { id?: number; anio: number; cliente_id: number; tipo: 'grande' | 'normal'; cambiada_a_mano: boolean; entregada: boolean }

/** Lo que solo ve Admin: movimientos, canastas y lecturas de todo el negocio. */
@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly db = inject(SupabaseService);
  private get sb() { return this.db.client; }

  private ok<T>(r: { data: unknown; error: { message: string } | null }, que: string): T {
    if (r.error) throw new Error(`No se pudo ${que}.${/row-level security|permission/i.test(r.error.message) ? ' No tienes permiso para esto.' : ''}`);
    return aNumeros(r.data) as T;
  }

  async movimientos(desde: string): Promise<Movimiento[]> {
    const r = await this.sb.from('movimientos').select('*').gte('fecha', desde).order('fecha', { ascending: false }).limit(500);
    return this.ok(r, 'cargar los movimientos');
  }
  async perfiles(): Promise<{ user_id: string; nombre: string; rol: string }[]> {
    return this.ok(await this.sb.from('perfiles').select('user_id, nombre, rol'), 'cargar usuarios');
  }

  async canastaConfig(anio: number): Promise<CanastaConfig | null> {
    return this.ok(await this.sb.from('canastas_config').select('*').eq('anio', anio).maybeSingle(), 'cargar canastas');
  }
  async guardarConfig(c: CanastaConfig): Promise<void> {
    this.ok(await this.sb.from('canastas_config').upsert(c), 'guardar canastas');
  }
  async canastas(anio: number): Promise<Canasta[]> {
    return this.ok(await this.sb.from('canastas').select('*').eq('anio', anio), 'cargar canastas');
  }
  async guardarCanastas(c: Canasta[]): Promise<void> {
    if (!c.length) return;
    const filas = c.map(({ id: _id, ...f }) => f);
    this.ok(await this.sb.from('canastas').upsert(filas, { onConflict: 'anio,cliente_id' }), 'guardar canastas');
  }
  async entregar(id: number, entregada: boolean): Promise<void> {
    this.ok(await this.sb.from('canastas').update({ entregada, entregada_en: entregada ? new Date().toISOString() : null }).eq('id', id), 'guardar la entrega');
  }

  async ajustesStock(desde: string, hasta: string) {
    const r = await this.sb.from('stock_ajustes').select('fecha, piezas, motivo, productos(nombre, precio_base)').gte('fecha', desde).lte('fecha', hasta).lt('piezas', 0);
    return this.ok<{ fecha: string; piezas: number; motivo: string; productos: { nombre: string; precio_base: number } | null }[]>(r, 'cargar ajustes');
  }
  async ventasRedondeadas(desde: string, hasta: string) {
    const r = await this.sb.from('venta_saldos').select('venta_id, fecha, total, anterior, pagado_total').gte('fecha', desde).lte('fecha', hasta).eq('debe', 0);
    const v = await this.sb.from('ventas').select('id').eq('redondeado', true).gte('fecha', desde).lte('fecha', hasta);
    const ids = new Set((this.ok<{ id: number }[]>(v, 'cargar ventas')).map((x) => x.id));
    return this.ok<{ venta_id: number; fecha: string; total: number; anterior: number; pagado_total: number }[]>(r, 'cargar ventas')
      .filter((x) => ids.has(x.venta_id)).map((x) => ({ ...x, perdido: Math.max(0, x.total + x.anterior - x.pagado_total) }));
  }
  async cajas(desde: string, hasta: string) {
    const r = await this.sb.from('caja_diaria').select('fecha, nota').gte('fecha', desde).lte('fecha', hasta);
    return this.ok<{ fecha: string; nota: string | null }[]>(r, 'cargar cajas');
  }
}
