import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../../core/supabase.service';
import { Producto } from '../camal/camal.service';

export type Metodo = 'yape' | 'efectivo' | 'no_pago';

export interface ClienteM {
  id: number;
  nombre: string;
  telefono: string | null;
  mercado: string | null;
  mercado_id: number | null;
  frecuente: boolean;
  color: string | null;
  paga: 'dia' | 'semana';
  pasaje: number;
  referido_por: number | null;
  activo: boolean;
  cliente_yapes: { id: number; nombre_yape: string }[];
}

export interface MercadoLugar { id: number; nombre: string; nota: string | null; activo: boolean }

export interface LineaVenta { producto_id: number | null; descripcion: string | null; kilos: number | null; precio_kg: number | null; monto: number }
export interface Descuento { texto: string; monto: number }

export interface Venta {
  id: number;
  origen: 'camal' | 'mercado';
  tipo: 'mayor' | 'menor';
  cliente_id: number | null;
  fecha: string;
  pasaje: number;
  anterior?: number;
  reemplazada_por?: number | null;
  total: number;
  pagado: number;
  metodo: Metodo;
  cobrado?: boolean;
  redondeado?: boolean;
  created_at: string;
  venta_lineas: (LineaVenta & { productos?: { nombre: string } | null })[];
  venta_descuentos: Descuento[];
}

export interface Saldo {
  venta_id: number;
  cliente_id: number | null;
  fecha: string;
  total: number;
  anterior?: number;
  reemplazada_por?: number | null;
  pagado_total: number;
  debe: number;
  origen: string;
}
export interface PagoCliente {
  id: number; cliente_id: number; venta_id: number | null; fecha: string; monto: number; metodo: string;
  recibido_por?: string | null;
}

/** Yape anotado que Especial todavía no confirma. */
export interface YapePendiente { id: number; cliente_id: number | null; venta_id: number | null; monto: number }

/** Lo que se puede cambiar de un ticket. Sin `metodo`, la forma de pago no se toca. */
export interface CambiosVenta {
  cliente_id: number | null;
  fecha: string;
  pasaje: number;
  anterior?: number;
  metodo?: Metodo;
  pagado?: number;
}
export type LineaCompra = { descripcion: string; kilos: number | null; precio_kg: number | null; monto: number };
export interface DatosCompra {
  proveedor_id: number; monto: number; pagado: number; metodo: Metodo; descuento: number; descuento_texto: string | null;
}

export interface ProveedorM { id: number; nombre: string; activo: boolean }
export interface Compra {
  id: number; fecha: string; proveedor_id: number; monto: number; pagado: number; debe: number; metodo: Metodo;
  descuento: number; descuento_texto: string | null; created_at: string; revision?: string | null;
  compra_lineas: { descripcion: string; kilos: number | null; precio_kg: number | null; monto: number }[];
}
export interface PagoProveedor { id: number; proveedor_id: number; fecha: string; monto: number; metodo: string }

export interface Gasto { id: number; fecha: string; categoria: 'negocio' | 'casa'; descripcion: string | null; monto: number; created_at: string }
export interface Atajo { id: number; tipo: 'menor' | 'negocio' | 'casa'; nombre: string | null; monto: number; orden: number }
export interface Caja {
  id?: number; fecha: string; sencillo_inicial: number; contado: number | null; sencillo_manana: number | null;
  se_llevo_a_casa: number | null; nota: string | null; recibido_por_especial?: boolean; created_at?: string;
}
export interface PrecioEspecial { cliente_id: number; producto_id: number; precio: number }

/** Supabase devuelve numeric como texto: se pasa a número (también dentro de listas). */
export function aNumeros<T>(x: T): T {
  if (Array.isArray(x)) return x.map(aNumeros) as T;
  if (x && typeof x === 'object') {
    const o: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(x as Record<string, unknown>)) {
      o[k] = typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && !['fecha', 'nombre', 'telefono', 'descripcion', 'texto', 'nombre_yape'].includes(k)
        ? Number(v)
        : aNumeros(v);
    }
    return o as T;
  }
  return x;
}

const VENTA = '*, venta_lineas(producto_id, descripcion, kilos, precio_kg, monto, productos(nombre)), venta_descuentos(texto, monto)';

@Injectable({ providedIn: 'root' })
export class MercadoService {
  private readonly db = inject(SupabaseService);
  private get sb() { return this.db.client; }

  private ok<T>(r: { data: unknown; error: { message: string } | null }, que: string): T {
    if (r.error) {
      const m = r.error.message;
      const extra = /row-level security|permission/i.test(m) ? ' No tienes permiso para esto.' : /duplicate|unique/i.test(m) ? ' Ya existe uno igual.' : /fetch|network/i.test(m) ? ' Revisa tu internet.' : '';
      throw new Error(`No se pudo ${que}.${extra}`);
    }
    return aNumeros(r.data) as T;
  }

  // ---------- Clientes
  async clientes(): Promise<ClienteM[]> {
    return this.ok(await this.sb.from('clientes').select('*, cliente_yapes(id, nombre_yape)').order('nombre'), 'cargar clientes');
  }
  async crearCliente(c: Partial<ClienteM>, yapes: string[]): Promise<void> {
    const nuevo = this.ok<{ id: number }>(await this.sb.from('clientes').insert(c).select('id').single(), 'guardar el cliente');
    if (yapes.length) this.ok(await this.sb.from('cliente_yapes').insert(yapes.map((y) => ({ cliente_id: nuevo.id, nombre_yape: y }))), 'guardar los Yapes');
  }
  async actualizarCliente(id: number, cambios: Partial<ClienteM>): Promise<void> {
    this.ok(await this.sb.from('clientes').update(cambios).eq('id', id), 'guardar el cliente');
  }

  async quitarYapeCliente(id: number): Promise<void> {
    this.ok(await this.sb.from('cliente_yapes').delete().eq('id', id), 'quitar el Yape');
  }
  async agregarYapesCliente(clienteId: number, yapes: string[]): Promise<void> {
    if (yapes.length) this.ok(await this.sb.from('cliente_yapes').insert(yapes.map((y) => ({ cliente_id: clienteId, nombre_yape: y }))), 'guardar los Yapes');
  }

  // ---------- Mercados (lugares de entrega)
  async mercados(): Promise<MercadoLugar[]> {
    return this.ok(await this.sb.from('mercados').select('id, nombre, nota, activo').order('nombre'), 'cargar los mercados');
  }
  async crearMercado(nombre: string, nota: string | null): Promise<void> {
    this.ok(await this.sb.from('mercados').insert({ nombre, nota }), 'guardar el mercado');
  }
  async actualizarMercado(id: number, cambios: Partial<MercadoLugar>): Promise<void> {
    this.ok(await this.sb.from('mercados').update(cambios).eq('id', id), 'guardar el mercado');
  }

  // ---------- Productos
  async productos(): Promise<Producto[]> {
    return this.ok(await this.sb.from('productos').select('*').order('orden').order('nombre'), 'cargar productos');
  }
  async crearProducto(nombre: string, orden: number): Promise<void> {
    this.ok(await this.sb.from('productos').insert({ nombre, orden }), 'guardar el producto');
  }
  async actualizarProducto(id: number, cambios: Partial<Producto> & { muestra_kilos?: boolean }): Promise<void> {
    this.ok(await this.sb.from('productos').update(cambios).eq('id', id), 'guardar el producto');
  }
  async preciosEspeciales(): Promise<PrecioEspecial[]> {
    return this.ok(await this.sb.from('cliente_precios').select('cliente_id, producto_id, precio'), 'cargar precios');
  }
  async guardarPrecioEspecial(p: PrecioEspecial): Promise<void> {
    this.ok(await this.sb.from('cliente_precios').upsert({ ...p, updated_at: new Date().toISOString() }), 'guardar el precio');
  }
  async borrarPrecioEspecial(clienteId: number, productoId: number): Promise<void> {
    this.ok(await this.sb.from('cliente_precios').delete().eq('cliente_id', clienteId).eq('producto_id', productoId), 'quitar el precio');
  }

  // ---------- Ventas
  async ventas(desde: string | null, hasta: string | null, filtro: { origen?: string; tipo?: string; cliente?: number } = {}): Promise<Venta[]> {
    let q = this.sb.from('ventas').select(VENTA).order('created_at');
    if (desde) q = q.gte('fecha', desde);
    if (hasta) q = q.lte('fecha', hasta);
    if (filtro.origen) q = q.eq('origen', filtro.origen);
    if (filtro.tipo) q = q.eq('tipo', filtro.tipo);
    if (filtro.cliente) q = q.eq('cliente_id', filtro.cliente);
    return this.ok(await q, 'cargar ventas');
  }
  async ventasPorIds(ids: number[]): Promise<Venta[]> {
    if (!ids.length) return [];
    return this.ok(await this.sb.from('ventas').select(VENTA).in('id', ids).order('fecha').order('created_at'), 'cargar ventas');
  }
  async ventasRecientesCliente(clienteId: number, limite = 20): Promise<Venta[]> {
    return this.ok(
      await this.sb.from('ventas').select(VENTA).eq('cliente_id', clienteId).eq('tipo', 'mayor')
        .order('fecha', { ascending: false }).order('created_at', { ascending: false }).limit(limite),
      'cargar ventas',
    );
  }
  async pagosDeVentas(ids: number[]): Promise<PagoCliente[]> {
    if (!ids.length) return [];
    return this.ok(await this.sb.from('pagos_clientes').select('*').in('venta_id', ids).order('fecha').order('created_at'), 'cargar pagos');
  }
  async crearVenta(v: { tipo: 'mayor' | 'menor'; cliente_id: number | null; fecha: string; pasaje: number; total: number; pagado: number; metodo: Metodo },
    lineas: LineaVenta[], descuentos: Descuento[] = []): Promise<number> {
    const nueva = this.ok<{ id: number }>(await this.sb.from('ventas').insert({ ...v, origen: 'mercado' }).select('id').single(), 'guardar la venta');
    if (lineas.length) this.ok(await this.sb.from('venta_lineas').insert(lineas.map((l) => ({ ...l, venta_id: nueva.id }))), 'guardar la venta');
    if (descuentos.length) this.ok(await this.sb.from('venta_descuentos').insert(descuentos.map((d) => ({ ...d, venta_id: nueva.id }))), 'guardar los descuentos');
    return nueva.id;
  }
  /** La base de datos recalcula deudas, pagos y cuentas sumadas. */
  async editarVenta(id: number, c: CambiosVenta, lineas: LineaVenta[], descuentos: Descuento[] = []): Promise<void> {
    this.rpc(await this.sb.rpc('editar_venta', {
      p_venta: id, p_cliente: c.cliente_id, p_fecha: c.fecha, p_pasaje: c.pasaje, p_anterior: c.anterior ?? 0,
      p_lineas: lineas, p_descuentos: descuentos, p_metodo: c.metodo ?? null, p_pagado: c.pagado ?? null,
    }));
  }
  async borrarVenta(id: number): Promise<void> {
    this.rpc(await this.sb.rpc('borrar_venta', { p_venta: id }));
  }
  /** Los mensajes de estas funciones ya vienen escritos para la usuaria. */
  private rpc(r: { error: { message: string } | null }): void {
    if (!r.error) return;
    throw new Error(/schema cache|could not find/i.test(r.error.message)
      ? 'Falta correr la migración 0020_editar_y_eliminar_tickets.sql en Supabase.'
      : r.error.message);
  }
  /** El Yape pendiente que se anotó junto con la venta, si hay. */
  async yapeAlVender(ventaId: number): Promise<number | null> {
    const filas = this.ok<{ monto: number }[]>(
      await this.sb.from('yapes').select('monto').eq('venta_id', ventaId).eq('pendiente', true).eq('al_vender', true), 'cargar el Yape');
    return filas[0]?.monto ?? null;
  }
  async saldos(): Promise<Saldo[]> {
    return this.ok(await this.sb.from('venta_saldos').select('*').gt('debe', 0), 'cargar las deudas');
  }
  async pagosClientes(desde: string, hasta: string, cliente?: number): Promise<PagoCliente[]> {
    let q = this.sb.from('pagos_clientes').select('*').gte('fecha', desde).lte('fecha', hasta);
    if (cliente) q = q.eq('cliente_id', cliente);
    return this.ok(await q, 'cargar pagos');
  }
  async registrarPago(p: { cliente_id: number; venta_id: number | null; fecha: string; monto: number; metodo: 'yape' | 'efectivo' }): Promise<void> {
    this.ok(await this.sb.from('pagos_clientes').insert(p), 'registrar el pago');
  }

  async yapesPendientes(): Promise<YapePendiente[]> {
    return this.ok(await this.sb.from('yapes').select('id, cliente_id, venta_id, monto').eq('pendiente', true), 'cargar los Yapes pendientes');
  }

  // ---------- Compras
  async proveedores(): Promise<ProveedorM[]> {
    return this.ok(await this.sb.from('proveedores_mercado').select('*').eq('activo', true).order('nombre'), 'cargar proveedores');
  }
  async crearProveedor(nombre: string): Promise<ProveedorM> {
    return this.ok(await this.sb.from('proveedores_mercado').insert({ nombre }).select('*').single(), 'guardar el proveedor');
  }
  async compras(desde: string | null, hasta: string, proveedor?: number): Promise<Compra[]> {
    let q = this.sb.from('compras_mercado').select('*, compra_lineas(descripcion, kilos, precio_kg, monto)').lte('fecha', hasta).order('created_at');
    if (desde) q = q.gte('fecha', desde);
    if (proveedor) q = q.eq('proveedor_id', proveedor);
    return this.ok(await q, 'cargar compras');
  }
  async pagosProveedores(desde: string | null, hasta: string): Promise<PagoProveedor[]> {
    let q = this.sb.from('pagos_proveedores_mercado').select('*').lte('fecha', hasta);
    if (desde) q = q.gte('fecha', desde);
    return this.ok(await q, 'cargar pagos');
  }
  async crearCompra(c: { fecha: string; proveedor_id: number; monto: number; pagado: number; metodo: Metodo; descuento: number; descuento_texto: string | null },
    lineas: LineaCompra[]): Promise<void> {
    const nueva = this.ok<{ id: number }>(await this.sb.from('compras_mercado').insert({ ...c, descripcion: lineas.map((l) => l.descripcion).join(', ') }).select('id').single(), 'guardar la compra');
    if (lineas.length) this.ok(await this.sb.from('compra_lineas').insert(lineas.map((l) => ({ ...l, compra_id: nueva.id }))), 'guardar la compra');
  }
  async editarCompra(id: number, c: DatosCompra, lineas: LineaCompra[]): Promise<void> {
    this.rpc(await this.sb.rpc('editar_compra', {
      p_compra: id, p_proveedor: c.proveedor_id, p_monto: c.monto, p_pagado: c.pagado, p_metodo: c.metodo,
      p_descuento: c.descuento, p_descuento_texto: c.descuento_texto, p_lineas: lineas,
    }));
  }
  async borrarCompra(id: number): Promise<void> {
    this.ok(await this.sb.from('compras_mercado').delete().eq('id', id), 'borrar la compra');
  }
  async pagarProveedor(p: { proveedor_id: number; fecha: string; monto: number; metodo: 'yape' | 'efectivo' }): Promise<void> {
    this.ok(await this.sb.from('pagos_proveedores_mercado').insert(p), 'registrar el pago');
  }

  // ---------- Gastos, atajos y caja
  async gastos(desde: string, hasta: string): Promise<Gasto[]> {
    return this.ok(await this.sb.from('gastos').select('*').gte('fecha', desde).lte('fecha', hasta).order('created_at'), 'cargar gastos');
  }
  async crearGastos(g: { fecha: string; categoria: 'negocio' | 'casa'; descripcion: string; monto: number }[]): Promise<void> {
    this.ok(await this.sb.from('gastos').insert(g), 'guardar los gastos');
  }
  async borrarGasto(id: number): Promise<void> {
    this.ok(await this.sb.from('gastos').delete().eq('id', id), 'borrar el gasto');
  }
  async atajos(tipo: Atajo['tipo']): Promise<Atajo[]> {
    return this.ok(await this.sb.from('atajos').select('*').eq('tipo', tipo).order('orden'), 'cargar atajos');
  }
  async actualizarAtajo(id: number, cambios: Partial<Pick<Atajo, 'nombre' | 'monto'>>): Promise<void> {
    this.ok(await this.sb.from('atajos').update(cambios).eq('id', id), 'guardar la tarjeta');
  }
  async crearAtajo(a: Pick<Atajo, 'tipo' | 'nombre' | 'monto' | 'orden'>): Promise<Atajo> {
    return this.ok(await this.sb.from('atajos').insert(a).select('*').single(), 'crear la tarjeta');
  }
  async borrarAtajo(id: number): Promise<void> {
    this.ok(await this.sb.from('atajos').delete().eq('id', id), 'quitar la tarjeta');
  }
  async caja(fecha: string): Promise<Caja | null> {
    return this.ok(await this.sb.from('caja_diaria').select('*').eq('fecha', fecha).maybeSingle(), 'cargar la caja');
  }
  async cajaAnterior(fecha: string): Promise<Caja | null> {
    return this.ok(await this.sb.from('caja_diaria').select('*').lt('fecha', fecha).order('fecha', { ascending: false }).limit(1).maybeSingle(), 'cargar la caja');
  }
  async guardarCaja(c: Caja): Promise<void> {
    const { id, recibido_por_especial: _r, created_at: _c, ...fila } = c;
    if (id) this.ok(await this.sb.from('caja_diaria').update(fila).eq('id', id), 'guardar la caja');
    else this.ok(await this.sb.from('caja_diaria').insert(fila), 'guardar la caja');
  }
  async costoCamal(desde: string, hasta: string): Promise<number> {
    const r = await this.sb.rpc('costo_camal', { desde, hasta });
    return r.error ? 0 : Number(r.data ?? 0);
  }
}

export function totalVenta(v: Pick<Venta, 'venta_lineas' | 'venta_descuentos' | 'pasaje'>): number {
  return v.venta_lineas.reduce((a, l) => a + l.monto, 0) + v.pasaje - v.venta_descuentos.reduce((a, d) => a + d.monto, 0);
}
