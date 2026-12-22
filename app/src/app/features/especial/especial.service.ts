import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../../core/supabase.service';
import { OrdenPago } from '../camal/camal.service';
import { aNumeros } from '../mercado/mercado.service';

export interface Yape {
  id: number; fecha: string; hora: string | null; nombre_yape: string; monto: number; cliente_id: number | null;
  venta_id: number | null; confirmado: boolean; resultado: 'queda_debiendo' | 'redondeado' | null; created_at: string;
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
  async pagarOrden(id: number, metodo: 'yape' | 'efectivo' | 'transferencia', monto: number, constancia: string | null = null): Promise<void> {
    const cambios: Record<string, unknown> = { estado: 'pagada', metodo, pagado_monto: monto };
    if (constancia) cambios['constancia_url'] = constancia;
    this.ok(await this.sb.from('ordenes_pago').update(cambios).eq('id', id), 'marcar como pagado');
  }

  /** Sube la foto (ya achicada) a la carpeta privada "constancias" y devuelve su ruta. */
  async subirConstancia(ordenId: number, foto: Blob): Promise<string> {
    const ruta = `orden-${ordenId}/${Date.now()}.jpg`;
    const r = await this.sb.storage.from('constancias').upload(ruta, foto, { contentType: 'image/jpeg', upsert: false });
    if (r.error) throw new Error(`No se pudo subir la foto.${/row-level security|not found|bucket/i.test(r.error.message) ? ' Revisa que se haya corrido la migración 0013.' : ' Prueba otra vez o paga sin foto.'}`);
    return ruta;
  }

  /** Enlace temporal (1 hora) para ver una constancia; la carpeta es privada. */
  async verConstancia(ruta: string): Promise<string> {
    const r = await this.sb.storage.from('constancias').createSignedUrl(ruta, 3600);
    if (r.error || !r.data) throw new Error('No se pudo abrir la foto.');
    return r.data.signedUrl;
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
  async ventasCamalPorCobrar(desde: string) {
    const r = await this.sb.from('ventas').select('id, fecha, cliente_id, total, cobrado, created_at').eq('origen', 'camal')
      .or(`cobrado.eq.false,fecha.gte.${desde}`).order('created_at', { ascending: false });
    return this.ok<{ id: number; fecha: string; cliente_id: number | null; total: number; cobrado: boolean }[]>(r, 'cargar ventas del camal');
  }
  async marcarCobrado(id: number): Promise<void> {
    this.ok(await this.sb.from('ventas').update({ cobrado: true }).eq('id', id), 'marcar cobrado');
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
