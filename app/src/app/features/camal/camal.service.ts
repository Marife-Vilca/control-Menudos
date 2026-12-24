import { Injectable, inject } from '@angular/core';
import { SupabaseService } from '../../core/supabase.service';

export interface Proveedor {
  id: number;
  nombre: string;
  color: string | null;
  precio_kg: number;
  agua_por_menudo: number;
  tiene_lavador: boolean;
  tarifa_lavador: number;
  activo: boolean;
}

export interface Trabajador {
  id: number;
  nombre: string;
  tarifa_camal: number;
  tarifa_chacra: number;
  activo: boolean;
}

export type ClaveTarifa = 'mototaxi_por_menudo' | 'flete_por_viaje' | 'descarne_por_cabeza';
export type Tarifas = Record<ClaveTarifa, number>;

export interface Menudo {
  id: number;
  dia_id: number;
  numero: number;
  peso_kg: number | null;
}

export interface DiaCamal {
  id: number;
  fecha: string;
  proveedor_id: number;
  especial: boolean;
  precio_kg: number;
  agua_por_menudo: number;
  tiene_lavador: boolean;
  tarifa_lavador: number;
  proveedores: { nombre: string; color: string | null } | null;
  menudos: Menudo[];
}

export interface Jornada {
  id?: number;
  fecha: string;
  especial: boolean;
  trabajador_id: number;
  tipo: 'camal' | 'chacra';
  menudos: number;
  tarifa: number;
}

export interface GastoCamal {
  id?: number;
  fecha: string;
  especial: boolean;
  tipo: 'movilidad' | 'flete' | 'descarne' | 'otro';
  cantidad: number;
  tarifa: number;
  monto: number;
  pagado: boolean;
}

export type EstadoOrden = 'por_ordenar' | 'enviada' | 'pagada';
export type DestinoOrden = 'proveedor' | 'trabajador' | 'descarne' | 'movilidad';

export interface OrdenPago {
  id: number;
  fecha: string;
  destinatario_tipo: DestinoOrden;
  proveedor_id: number | null;
  trabajador_id: number | null;
  destinatario_nombre: string | null;
  monto: number;
  anterior: number;
  total: number;
  estado: EstadoOrden;
  metodo: string | null;
  pagado_monto?: number | null;
  created_at?: string;
}

export interface Producto {
  id: number;
  nombre: string;
  piezas_por_menudo: number;
  se_parte_en: number;
  cobra_por: 'kilo' | 'unidad' | 'monto';
  precio_base: number;
  orden: number;
  activo: boolean;
}

export interface Cliente {
  id: number;
  nombre: string;
  color: string | null;
  frecuente: boolean;
}

export interface PedidoLinea {
  id?: number;
  pedido_id?: number;
  producto_id: number;
  pide_cantidad: number | null;
  pide_kg: number | null;
  le_doy: number;
}

export interface Pedido {
  id: number;
  fecha: string;
  cliente_id: number;
  clientes: { nombre: string; color: string | null } | null;
  pedido_lineas: PedidoLinea[];
}

export interface VentaCamal {
  id: number;
  fecha: string;
  cliente_id: number | null;
  total: number;
  cobrado: boolean;
  clientes: { nombre: string; color: string | null } | null;
}

const num = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));

/** Total de un día de camal: kilos × precio + agua + lavador (los menudos sin peso no suman kilos). */
export function costoDia(d: DiaCamal) {
  const n = d.menudos.length;
  const kg = d.menudos.reduce((a, m) => a + num(m.peso_kg), 0);
  const sinPeso = d.menudos.filter((m) => m.peso_kg === null).length;
  const menudos = kg * num(d.precio_kg);
  const agua = n * num(d.agua_por_menudo);
  const lavador = d.tiene_lavador ? n * num(d.tarifa_lavador) : 0;
  return { n, kg, sinPeso, menudos, agua, lavador, total: menudos + agua + lavador };
}

/** Acceso a las tablas del camal en Supabase. */
@Injectable({ providedIn: 'root' })
export class CamalService {
  private readonly db = inject(SupabaseService);

  private get sb() {
    return this.db.client;
  }

  private ok<T>(r: { data: T | null; error: { message: string } | null }, que: string): T {
    if (r.error) throw new Error(`No se pudo ${que}. ${traducir(r.error.message)}`);
    return r.data as T;
  }

  // ---------- Configuración
  async proveedores(soloActivos = false): Promise<Proveedor[]> {
    let q = this.sb.from('proveedores').select('*').order('nombre');
    if (soloActivos) q = q.eq('activo', true);
    return this.ok(await q, 'cargar proveedores').map(numerizar) as Proveedor[];
  }

  async crearProveedor(p: Omit<Proveedor, 'id' | 'activo'>): Promise<void> {
    this.ok(await this.sb.from('proveedores').insert(p), 'guardar el proveedor');
  }

  async actualizarProveedor(id: number, cambios: Partial<Proveedor>): Promise<void> {
    this.ok(await this.sb.from('proveedores').update(cambios).eq('id', id), 'guardar el proveedor');
  }

  async trabajadores(soloActivos = false): Promise<Trabajador[]> {
    let q = this.sb.from('trabajadores').select('*').order('nombre');
    if (soloActivos) q = q.eq('activo', true);
    return this.ok(await q, 'cargar trabajadores').map(numerizar) as Trabajador[];
  }

  async crearTrabajador(t: Omit<Trabajador, 'id' | 'activo'>): Promise<void> {
    this.ok(await this.sb.from('trabajadores').insert(t), 'guardar el trabajador');
  }

  async actualizarTrabajador(id: number, cambios: Partial<Trabajador>): Promise<void> {
    this.ok(await this.sb.from('trabajadores').update(cambios).eq('id', id), 'guardar el trabajador');
  }

  async tarifas(): Promise<Tarifas> {
    const filas = this.ok(await this.sb.from('tarifas').select('clave, monto'), 'cargar tarifas') as { clave: ClaveTarifa; monto: number }[];
    const t: Tarifas = { mototaxi_por_menudo: 0, flete_por_viaje: 0, descarne_por_cabeza: 0 };
    for (const f of filas) t[f.clave] = num(f.monto);
    return t;
  }

  async guardarTarifa(clave: ClaveTarifa, monto: number): Promise<void> {
    this.ok(
      await this.sb.from('tarifas').update({ monto, updated_at: new Date().toISOString() }).eq('clave', clave),
      'guardar la tarifa',
    );
  }

  // ---------- Días y menudos
  async dias(desde: string, hasta: string): Promise<DiaCamal[]> {
    const r = await this.sb
      .from('dias_camal')
      .select('*, proveedores(nombre, color), menudos(id, dia_id, numero, peso_kg)')
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('fecha');
    return (this.ok(r, 'cargar los días') as DiaCamal[]).map(numerizarDia);
  }

  async diasSinPeso(): Promise<DiaCamal[]> {
    const ids = this.ok(
      await this.sb.from('menudos').select('dia_id').is('peso_kg', null),
      'cargar los pesos pendientes',
    ) as { dia_id: number }[];
    const unicos = [...new Set(ids.map((x) => x.dia_id))];
    if (!unicos.length) return [];
    const r = await this.sb
      .from('dias_camal')
      .select('*, proveedores(nombre, color), menudos(id, dia_id, numero, peso_kg)')
      .in('id', unicos)
      .order('fecha', { ascending: false });
    return (this.ok(r, 'cargar los días') as DiaCamal[]).map(numerizarDia);
  }

  async contarMenudos(): Promise<{ conPeso: number; sinPeso: number }> {
    const [a, b] = await Promise.all([
      this.sb.from('menudos').select('id', { count: 'exact', head: true }).not('peso_kg', 'is', null),
      this.sb.from('menudos').select('id', { count: 'exact', head: true }).is('peso_kg', null),
    ]);
    return { conPeso: a.count ?? 0, sinPeso: b.count ?? 0 };
  }

  /** Guarda un día: si ya existe ese proveedor en esa fecha, le suma los menudos. */
  async registrarDia(fecha: string, proveedorId: number, especial: boolean, pesos: (number | null)[]): Promise<void> {
    const existente = this.ok(
      await this.sb
        .from('dias_camal')
        .select('id, menudos(numero)')
        .eq('fecha', fecha)
        .eq('proveedor_id', proveedorId)
        .eq('especial', especial)
        .maybeSingle(),
      'buscar el día',
    ) as { id: number; menudos: { numero: number }[] } | null;

    let diaId: number;
    let desde = 1;
    if (existente) {
      diaId = existente.id;
      desde = Math.max(0, ...existente.menudos.map((m) => m.numero)) + 1;
    } else {
      const nuevo = this.ok(
        await this.sb.from('dias_camal').insert({ fecha, proveedor_id: proveedorId, especial }).select('id').single(),
        'guardar el día',
      ) as { id: number };
      diaId = nuevo.id;
    }
    const filas = pesos.map((peso, i) => ({ dia_id: diaId, numero: desde + i, peso_kg: peso }));
    this.ok(await this.sb.from('menudos').insert(filas), 'guardar los menudos');
  }

  async guardarPesos(pesos: { id: number; peso_kg: number }[]): Promise<void> {
    for (const p of pesos) {
      this.ok(await this.sb.from('menudos').update({ peso_kg: p.peso_kg }).eq('id', p.id), 'guardar los pesos');
    }
  }

  // ---------- Jornada y gastos
  async jornadas(desde: string, hasta: string, especial?: boolean): Promise<Jornada[]> {
    let q = this.sb.from('jornadas').select('id, fecha, especial, trabajador_id, tipo, menudos, tarifa').gte('fecha', desde).lte('fecha', hasta);
    if (especial !== undefined) q = q.eq('especial', especial);
    return (this.ok(await q, 'cargar la jornada') as Jornada[]).map(numerizar) as Jornada[];
  }

  async guardarJornada(j: Jornada): Promise<void> {
    const { id: _id, ...fila } = j;
    this.ok(
      await this.sb.from('jornadas').upsert(fila, { onConflict: 'fecha,especial,trabajador_id' }),
      'guardar la jornada',
    );
  }

  async gastos(desde: string, hasta: string, especial?: boolean): Promise<GastoCamal[]> {
    let q = this.sb.from('gastos_camal').select('id, fecha, especial, tipo, cantidad, tarifa, monto, pagado').gte('fecha', desde).lte('fecha', hasta);
    if (especial !== undefined) q = q.eq('especial', especial);
    return (this.ok(await q, 'cargar los gastos') as GastoCamal[]).map(numerizar) as GastoCamal[];
  }

  /** Crea o actualiza el gasto de ese tipo en ese día. */
  async guardarGasto(g: GastoCamal): Promise<void> {
    if (g.id) {
      const { id, ...cambios } = g;
      this.ok(await this.sb.from('gastos_camal').update(cambios).eq('id', id), 'guardar el gasto');
    } else {
      const { id: _id, ...fila } = g;
      this.ok(await this.sb.from('gastos_camal').insert(fila), 'guardar el gasto');
    }
  }

  // ---------- Órdenes de pago
  async ordenes(desde: string, hasta: string): Promise<OrdenPago[]> {
    const r = await this.sb.from('ordenes_pago').select('*').gte('fecha', desde).lte('fecha', hasta);
    return (this.ok(r, 'cargar las órdenes') as OrdenPago[]).map(numerizar) as OrdenPago[];
  }

  /**
   * Lo que quedó sin pagar de semanas anteriores: por cada destinatario, la última orden anterior.
   * Pagada completa: no queda nada. Pagada en parte: queda el resto. Sin pagar: queda todo.
   * (Cada orden ya incluye su propio "anterior", por eso solo cuenta la última.)
   */
  async ordenesPendientesAntes(fecha: string): Promise<OrdenPago[]> {
    const r = await this.sb.from('ordenes_pago').select('*').lt('fecha', fecha)
      .order('fecha', { ascending: false }).order('created_at', { ascending: false });
    const todas = (this.ok(r, 'cargar las órdenes') as OrdenPago[]).map(numerizar) as OrdenPago[];
    return ultimasPorDestino(todas)
      .map((o) => ({ ...o, total: o.estado === 'pagada' ? Math.max(0, o.total - (o.pagado_monto ?? o.total)) : o.total }))
      .filter((o) => o.total > 0.004);
  }

  async darOrden(o: {
    fecha: string;
    destinatario_tipo: DestinoOrden;
    proveedor_id?: number | null;
    trabajador_id?: number | null;
    destinatario_nombre: string;
    monto: number;
    anterior: number;
  }): Promise<void> {
    this.ok(await this.sb.from('ordenes_pago').insert({ ...o, estado: 'enviada' }), 'dar la orden');
  }

  // ---------- Productos, stock y reparto
  async productos(): Promise<Producto[]> {
    const r = await this.sb.from('productos').select('*').eq('activo', true).order('orden').order('nombre');
    return (this.ok(r, 'cargar productos') as Producto[]).map(numerizar) as Producto[];
  }

  async stockDia(fecha: string): Promise<{ toro: number; vaca: number } | null> {
    const r = await this.sb.from('stock_diario').select('toro, vaca').eq('fecha', fecha).maybeSingle();
    return this.ok(r, 'cargar el stock') as { toro: number; vaca: number } | null;
  }

  async guardarStockDia(fecha: string, toro: number, vaca: number): Promise<void> {
    this.ok(
      await this.sb.from('stock_diario').upsert({ fecha, toro, vaca, updated_at: new Date().toISOString() }),
      'guardar el stock',
    );
  }

  async ajustes(fecha: string): Promise<{ producto_id: number; piezas: number }[]> {
    const r = await this.sb.from('stock_ajustes').select('producto_id, piezas').eq('fecha', fecha);
    return (this.ok(r, 'cargar ajustes') as { producto_id: number; piezas: number }[]).map(numerizar) as {
      producto_id: number;
      piezas: number;
    }[];
  }

  async agregarAjuste(fecha: string, productoId: number, piezas: number, motivo: string): Promise<void> {
    this.ok(
      await this.sb.from('stock_ajustes').insert({ fecha, producto_id: productoId, piezas, motivo }),
      'guardar el ajuste',
    );
  }

  async pedidos(fecha: string): Promise<Pedido[]> {
    const r = await this.sb
      .from('pedidos')
      .select('id, fecha, cliente_id, clientes(nombre, color), pedido_lineas(id, pedido_id, producto_id, pide_cantidad, pide_kg, le_doy)')
      .eq('fecha', fecha)
      .order('created_at');
    const lista = this.ok(r, 'cargar pedidos') as unknown as Pedido[];
    return lista.map((p) => ({ ...p, pedido_lineas: p.pedido_lineas.map(numerizar) as PedidoLinea[] }));
  }

  async crearPedido(fecha: string, clienteId: number, lineas: PedidoLinea[]): Promise<void> {
    const p = this.ok(
      await this.sb.from('pedidos').insert({ fecha, cliente_id: clienteId }).select('id').single(),
      'guardar el pedido',
    ) as { id: number };
    if (lineas.length) {
      this.ok(
        await this.sb.from('pedido_lineas').insert(lineas.map((l) => ({ ...l, pedido_id: p.id }))),
        'guardar el pedido',
      );
    }
  }

  async guardarLeDoy(lineas: { id: number; le_doy: number }[]): Promise<void> {
    for (const l of lineas) {
      this.ok(await this.sb.from('pedido_lineas').update({ le_doy: l.le_doy }).eq('id', l.id), 'guardar el reparto');
    }
  }

  // ---------- Clientes y ventas
  async clientes(): Promise<Cliente[]> {
    const r = await this.sb.from('clientes').select('id, nombre, color, frecuente').eq('activo', true).order('nombre');
    return this.ok(r, 'cargar clientes') as Cliente[];
  }

  async crearCliente(nombre: string): Promise<Cliente> {
    const r = await this.sb.from('clientes').insert({ nombre }).select('id, nombre, color, frecuente').single();
    return this.ok(r, 'guardar el cliente') as Cliente;
  }

  async ventasCamal(desde: string, hasta: string): Promise<VentaCamal[]> {
    const r = await this.sb
      .from('ventas')
      .select('id, fecha, cliente_id, total, cobrado, clientes(nombre, color)')
      .eq('origen', 'camal')
      .gte('fecha', desde)
      .lte('fecha', hasta)
      .order('created_at', { ascending: false });
    return (this.ok(r, 'cargar las ventas') as unknown as VentaCamal[]).map(numerizar) as VentaCamal[];
  }

  async crearVentaCamal(
    fecha: string,
    clienteId: number,
    lineas: { producto_id: number | null; descripcion?: string | null; kilos?: number | null; precio_kg?: number | null; monto: number }[],
    extra: {
      pasaje?: number;
      anterior?: number;
      total?: number;
      descuentos?: { texto: string; monto: number }[];
      reemplazarIds?: number[];
    } = {},
  ): Promise<number> {
    const pasaje = extra.pasaje ?? 0;
    const anterior = extra.anterior ?? 0;
    const descTotal = (extra.descuentos ?? []).reduce((a, d) => a + d.monto, 0);
    const total = extra.total ?? Math.max(0, lineas.reduce((a, l) => a + l.monto, 0) + pasaje - descTotal);
    const v = this.ok(
      await this.sb
        .from('ventas')
        .insert({
          origen: 'camal',
          tipo: 'mayor',
          cliente_id: clienteId,
          fecha,
          pasaje,
          anterior,
          total,
          pagado: 0,
          metodo: 'yape',
          check_especial: true,
        })
        .select('id')
        .single(),
      'guardar la venta',
    ) as { id: number };
    if (lineas.length) {
      this.ok(
        await this.sb.from('venta_lineas').insert(lineas.map((l) => ({
          venta_id: v.id,
          producto_id: l.producto_id,
          descripcion: l.descripcion ?? null,
          kilos: l.kilos ?? null,
          precio_kg: l.precio_kg ?? null,
          monto: l.monto,
        }))),
        'guardar la venta',
      );
    }
    if (extra.descuentos?.length) {
      this.ok(
        await this.sb.from('venta_descuentos').insert(extra.descuentos.map((d) => ({ ...d, venta_id: v.id }))),
        'guardar los descuentos',
      );
    }
    if (extra.reemplazarIds?.length) {
      this.ok(
        await this.sb.from('ventas').update({ reemplazada_por: v.id }).in('id', extra.reemplazarIds),
        'actualizar las deudas anteriores',
      );
    }
    return v.id;
  }

  async actualizarVentaCamal(
    ventaId: number,
    fecha: string,
    clienteId: number,
    lineas: { producto_id: number | null; descripcion?: string | null; kilos?: number | null; precio_kg?: number | null; monto: number }[],
    extra: {
      pasaje?: number;
      anterior?: number;
      total?: number;
      descuentos?: { texto: string; monto: number }[];
    } = {},
  ): Promise<void> {
    const pasaje = extra.pasaje ?? 0;
    const anterior = extra.anterior ?? 0;
    const descTotal = (extra.descuentos ?? []).reduce((a, d) => a + d.monto, 0);
    const total = extra.total ?? Math.max(0, lineas.reduce((a, l) => a + l.monto, 0) + pasaje - descTotal);

    this.ok(
      await this.sb.from('ventas').update({
        cliente_id: clienteId,
        fecha,
        pasaje,
        anterior,
        total,
      }).eq('id', ventaId),
      'actualizar la venta',
    );
    this.ok(await this.sb.from('venta_lineas').delete().eq('venta_id', ventaId), 'actualizar los productos');
    if (lineas.length) {
      this.ok(
        await this.sb.from('venta_lineas').insert(lineas.map((l) => ({
          venta_id: ventaId,
          producto_id: l.producto_id,
          descripcion: l.descripcion ?? null,
          kilos: l.kilos ?? null,
          precio_kg: l.precio_kg ?? null,
          monto: l.monto,
        }))),
        'guardar los productos',
      );
    }
    this.ok(await this.sb.from('venta_descuentos').delete().eq('venta_id', ventaId), 'actualizar los descuentos');
    if (extra.descuentos?.length) {
      this.ok(
        await this.sb.from('venta_descuentos').insert(extra.descuentos.map((d) => ({ ...d, venta_id: ventaId }))),
        'guardar los descuentos',
      );
    }
  }
}

/** La orden más reciente de cada destinatario (la lista viene de la más nueva a la más vieja). */
export function ultimasPorDestino<T extends OrdenPago>(ordenes: T[]): T[] {
  const vistos = new Set<string>();
  return ordenes.filter((o) => {
    const k = `${o.destinatario_tipo}-${o.proveedor_id ?? ''}-${o.trabajador_id ?? ''}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/** Supabase devuelve numeric como texto: se pasa a número. */
function numerizar<T extends object>(fila: T): T {
  const copia = { ...fila } as Record<string, unknown>;
  for (const [k, v] of Object.entries(copia)) {
    if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) && !['fecha', 'nombre', 'clave'].includes(k)) {
      copia[k] = Number(v);
    }
  }
  return copia as unknown as T;
}

function numerizarDia(d: DiaCamal): DiaCamal {
  return {
    ...numerizar(d),
    menudos: [...(d.menudos ?? [])].map(numerizar).sort((a, b) => a.numero - b.numero),
  };
}

function traducir(msg: string): string {
  if (/duplicate key|unique/i.test(msg)) return 'Ya existe un registro igual.';
  if (/row-level security|permission/i.test(msg)) return 'No tienes permiso para esto.';
  if (/Failed to fetch|network/i.test(msg)) return 'Revisa tu conexión a internet.';
  return '';
}
