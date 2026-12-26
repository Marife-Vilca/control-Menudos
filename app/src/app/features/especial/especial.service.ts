import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../../core/supabase.service';
import { OrdenPago } from '../camal/camal.service';
import { aNumeros } from '../mercado/mercado.service';

export interface Yape {
  id: number; fecha: string; hora: string | null; nombre_yape: string; monto: number; cliente_id: number | null;
  venta_id: number | null; confirmado: boolean; resultado: 'queda_debiendo' | 'redondeado' | null; created_at: string;
  /** Todavía no se descontó de la deuda. */
  pendiente?: boolean;
}

/** Un Yape que llegó al celular de Especial (lo manda la app Android). */
export interface NotificacionYape {
  id: number; nombre_yape: string; monto: number; recibido_en: string;
  cliente_id: number | null; yape_id: number | null; estado: 'nueva' | 'unida' | 'ignorada';
}

@Injectable({ providedIn: 'root' })
export class EspecialService {
  private readonly db = inject(SupabaseService);
  private get sb() { return this.db.client; }

  private ok<T>(r: { data: unknown; error: { message: string } | null }, que: string): T {
    if (r.error) {
      const m = r.error.message;
      const extra = /Solo Especial/i.test(m) ? ' Esto solo lo puede hacer la cuenta de Especial.' : /row-level security|permission/i.test(m) ? ' No tienes permiso para esto.' : /fetch|network/i.test(m) ? ' Revisa tu internet.' : '';
      throw new Error(`No se pudo ${que}.${extra}`);
    }
    return aNumeros(r.data) as T;
  }

  async ordenes(): Promise<OrdenPago[]> {
    const r = await this.sb.from('ordenes_pago').select('*').neq('estado', 'por_ordenar').order('fecha', { ascending: false }).order('created_at', { ascending: false });
    return this.ok(r, 'cargar las órdenes');
  }
  async pagarOrden(id: number, metodo: 'yape' | 'efectivo' | 'transferencia', monto: number): Promise<void> {
    this.ok(await this.sb.from('ordenes_pago').update({ estado: 'pagada', metodo, pagado_monto: monto }).eq('id', id), 'marcar como pagado');
  }

  async yapes(desde: string): Promise<Yape[]> {
    const r = await this.sb.from('yapes').select('*').or(`confirmado.eq.false,fecha.gte.${desde}`).order('created_at', { ascending: false });
    return this.ok(r, 'cargar los Yapes');
  }
  async confirmarYape(y: Yape, cambios: { cliente_id?: number | null; resultado?: 'queda_debiendo' | 'redondeado' | null }): Promise<void> {
    this.ok(await this.sb.from('yapes').update({ confirmado: true, ...cambios }).eq('id', y.id), 'confirmar el Yape');
    if (cambios.resultado === 'redondeado' && y.venta_id) {
      this.ok(await this.sb.from('ventas').update({ redondeado: true }).eq('id', y.venta_id), 'redondear la venta');
    }
  }
  async descartarYape(id: number): Promise<void> {
    this.ok(await this.sb.from('yapes').delete().eq('id', id), 'quitar el Yape');
  }
  /** Anota lo pagado y perdona la diferencia (máximo S/ 5). Devuelve lo que se perdió. */
  async saldarCuenta(clienteId: number, monto: number, metodo: 'yape' | 'efectivo'): Promise<number> {
    const r = await this.sb.rpc('saldar_cuenta', { p_cliente: clienteId, p_monto: monto, p_metodo: metodo });
    if (r.error) {
      throw new Error(/schema cache|could not find/i.test(r.error.message)
        ? 'Falta correr la migración 0019_yape_pendiente_y_saldar.sql en Supabase.'
        : r.error.message);
    }
    return Number(r.data);
  }
  async ventasCamalPorCobrar(desde: string) {
    const r = await this.sb.from('ventas').select('id, fecha, cliente_id, total, anterior, cobrado, reemplazada_por, created_at').eq('origen', 'camal')
      .or(`cobrado.eq.false,fecha.gte.${desde}`).order('created_at', { ascending: false });
    return this.ok<{
      id: number;
      fecha: string;
      cliente_id: number | null;
      total: number;
      anterior?: number;
      cobrado: boolean;
      reemplazada_por?: number | null;
    }[]>(r, 'cargar ventas del camal');
  }
  async marcarCobrado(id: number): Promise<void> {
    this.ok(await this.sb.from('ventas').update({ cobrado: true }).eq('id', id), 'marcar cobrado');
  }
  /** Anota una parte (o todo) de lo que pagó un cliente del camal (Yape o Efectivo). Devuelve lo que queda debiendo. */
  async cobrarCamal(ventaId: number, monto: number, metodo: 'yape' | 'efectivo' = 'yape'): Promise<number> {
    const r = await this.sb.rpc('cobrar_venta_camal', { p_venta: ventaId, p_monto: monto, p_metodo: metodo });
    if (r.error) {
      throw new Error(/function|schema cache/i.test(r.error.message)
        ? 'Falta correr la migración 0018_camal_rollover_y_cobros.sql en Supabase.'
        : r.error.message);
    }
    return Number(r.data);
  }
  async notificaciones(desde: string): Promise<NotificacionYape[]> {
    const r = await this.sb.from('yape_notificaciones').select('id, nombre_yape, monto, recibido_en, cliente_id, yape_id, estado')
      .gte('recibido_en', desde).order('recibido_en', { ascending: false }).limit(200);
    // Si todavía no se corrió la migración 0014, la pantalla sigue funcionando sin esto.
    if (r.error) return [];
    return this.ok(r, 'cargar los Yapes del celular');
  }
  /** Dice de quién es un Yape que llegó al celular; la app aprende ese nombre. */
  async asignarNotificacion(id: number, clienteId: number): Promise<void> {
    const r = await this.sb.rpc('asignar_notificacion', { p_id: id, p_cliente: clienteId });
    if (r.error) throw new Error(r.error.message);
  }
  async ignorarNotificacion(id: number): Promise<void> {
    this.ok(await this.sb.from('yape_notificaciones').update({ estado: 'ignorada' }).eq('id', id), 'guardar');
  }
  async pagosDeVentas(ids: number[]): Promise<{ venta_id: number; fecha: string; monto: number; metodo: string }[]> {
    if (!ids.length) return [];
    const r = await this.sb.from('pagos_clientes').select('venta_id, fecha, monto, metodo, created_at').in('venta_id', ids).order('created_at');
    return this.ok(r, 'cargar los pagos');
  }

  async revisarCompra(id: number, revision: 'si_pago' | 'no_cuadra'): Promise<void> {
    this.ok(await this.sb.from('compras_mercado').update({ revision }).eq('id', id), 'guardar la revisión');
  }
  async revisarPagoProveedor(id: number, revision: 'si_pago' | 'no_cuadra'): Promise<void> {
    this.ok(await this.sb.from('pagos_proveedores_mercado').update({ revision }).eq('id', id), 'guardar la revisión');
  }
  async cajas(desde: string) {
    return this.ok<{ id: number; fecha: string; sencillo_inicial: number; contado: number | null; sencillo_manana: number | null; se_llevo_a_casa: number | null; nota: string | null; recibido_por_especial: boolean }[]>(
      await this.sb.from('caja_diaria').select('*').gte('fecha', desde).order('fecha', { ascending: false }), 'cargar las cajas');
  }
  async recibirCaja(id: number): Promise<void> {
    this.ok(await this.sb.from('caja_diaria').update({ recibido_por_especial: true }).eq('id', id), 'marcar recibido');
  }
}
