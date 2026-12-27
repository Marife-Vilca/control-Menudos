import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { diaLargo, hoyISO, sumarDias } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { AdminService, Movimiento } from './admin.service';
import { AvisosService } from '../../core/avisos.service';

const TABLAS: Record<string, string> = {
  ventas: 'una venta', venta_lineas: 'una línea de venta', pagos_clientes: 'un pago de cliente', compras_mercado: 'una compra',
  compra_lineas: 'una línea de compra', pagos_proveedores_mercado: 'un pago a proveedor', gastos: 'un gasto', caja_diaria: 'la caja',
  dias_camal: 'un día del camal', menudos: 'un menudo', jornadas: 'una jornada', gastos_camal: 'un gasto del camal',
  ordenes_pago: 'una orden de pago', clientes: 'un cliente', cliente_yapes: 'un Yape de cliente', cliente_precios: 'un precio especial',
  productos: 'un producto', proveedores: 'un proveedor', proveedores_mercado: 'un proveedor del mercado', trabajadores: 'un trabajador',
  tarifas: 'una tarifa', perfiles: 'un usuario', yapes: 'un Yape', stock_dia: 'el stock', stock_ajustes: 'un ajuste de stock',
  pedidos: 'un pedido', pedido_lineas: 'una línea de pedido', atajos: 'un atajo', canastas: 'una canasta', canastas_config: 'las canastas',
};
const ROLES: Record<string, string> = { admin: 'Admin', camal: 'Camal', mercado: 'Mercado', especial: 'Especial' };
const NO_MOSTRAR = new Set(['venta_lineas', 'compra_lineas', 'pedido_lineas', 'menudos']);

@Component({
  selector: 'app-admin-movimientos',
  templateUrl: './movimientos.page.html',
  styleUrls: ['../mercado/mercado.scss', './admin.scss', './movimientos.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class MovimientosPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(AdminService);

  readonly lista = signal<Movimiento[]>([]);
  readonly nombres = signal(new Map<string, string>());
  readonly filtro = signal<'todos' | 'camal' | 'mercado' | 'especial' | 'admin' | 'cambios'>('todos');
  readonly cargando = signal(true);

  readonly filtros = [
    { id: 'todos' as const, txt: 'Todos' }, { id: 'camal' as const, txt: 'Camal' }, { id: 'mercado' as const, txt: 'Mercado' },
    { id: 'especial' as const, txt: 'Especial' }, { id: 'admin' as const, txt: 'Admin' }, { id: 'cambios' as const, txt: 'Cambios y borrados' },
  ];

  readonly dias = computed(() => {
    const f = this.filtro();
    const xs = this.lista().filter((m) => !NO_MOSTRAR.has(m.tabla) || m.accion !== 'creado')
      .filter((m) => f === 'todos' || (f === 'cambios' ? m.accion !== 'creado' : m.rol === f));
    const grupos = new Map<string, ReturnType<MovimientosPage['item']>[]>();
    for (const m of xs) {
      const d = new Date(m.fecha);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      grupos.set(k, [...(grupos.get(k) ?? []), this.item(m)]);
    }
    const hoy = hoyISO();
    return [...grupos].map(([k, items]) => ({ dia: k === hoy ? 'Hoy' : k === sumarDias(hoy, -1) ? 'Ayer' : diaLargo(k), items }));
  });

  private item(m: Movimiento) {
    const fila = (m.despues ?? m.antes ?? {}) as Record<string, unknown>;
    const que = TABLAS[m.tabla] ?? m.tabla;
    const verbo = m.accion === 'creado' ? 'Anotó' : m.accion === 'editado' ? 'Cambió' : 'Borró';
    const detalle = (fila['nombre'] ?? fila['descripcion'] ?? fila['nombre_yape'] ?? '') as string;
    const monto = Number(fila['total'] ?? fila['monto'] ?? NaN);
    let cambio = '';
    if (m.accion === 'editado' && m.antes && m.despues) {
      const campos = Object.keys(m.despues).filter((c) => !['updated_at', 'created_at'].includes(c) && JSON.stringify(m.antes![c]) !== JSON.stringify(m.despues![c]));
      cambio = campos.slice(0, 2).map((c) => `${c.replace(/_/g, ' ')}: ${this.valor(m.antes![c])} → ${this.valor(m.despues![c])}`).join(' · ');
    }
    return {
      id: m.id, hora: new Date(m.fecha).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
      rol: ROLES[m.rol ?? ''] ?? 'Sistema', rolId: m.rol ?? 'sistema', quien: m.user_id ? (this.nombres().get(m.user_id) ?? '') : '',
      marca: m.accion !== 'creado', marcaTxt: m.accion === 'editado' ? 'Cambiado' : 'Borrado', borrado: m.accion === 'borrado',
      txt: `${verbo} ${que}${detalle ? ` · ${detalle}` : ''}`, cambio, monto: Number.isFinite(monto) ? soles(monto) : '',
    };
  }

  private valor(v: unknown): string {
    if (v === null || v === undefined) return '—';
    if (typeof v === 'boolean') return v ? 'sí' : 'no';
    return String(v);
  }

  async ngOnInit(): Promise<void> {
    try {
      const [m, p] = await Promise.all([this.api.movimientos(sumarDias(hoyISO(), -14)), this.api.perfiles()]);
      this.lista.set(m);
      this.nombres.set(new Map(p.map((x) => [x.user_id, x.nombre])));
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
    finally { this.cargando.set(false); }
  }
}
