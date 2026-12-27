import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, diaLargo, hoyISO, sumarDias } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { movimientosCaja } from '../mercado/caja-movimientos';
import { Compra, Gasto, MercadoService, PagoCliente, PagoProveedor, ProveedorM, Venta } from '../mercado/mercado.service';
import { EspecialService } from './especial.service';
import { AvisosService } from '../../core/avisos.service';

type Revision = 'si_pago' | 'no_cuadra' | null;
type CajaFila = Awaited<ReturnType<EspecialService['cajas']>>[number];

@Component({
  selector: 'app-especial-mercado',
  imports: [AvatarComponent],
  templateUrl: './mercado.page.html',
  styleUrls: ['../mercado/mercado.scss', './mercado.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class RevisarMercadoPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(EspecialService);
  private readonly mercado = inject(MercadoService);

  readonly desde = sumarDias(hoyISO(), -14);
  readonly compras = signal<Compra[]>([]);
  readonly pagosProv = signal<(PagoProveedor & { revision?: Revision })[]>([]);
  readonly provs = signal<ProveedorM[]>([]);
  readonly cajas = signal<CajaFila[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly pagosClientes = signal<PagoCliente[]>([]);
  readonly gastos = signal<Gasto[]>([]);
  readonly abiertos = signal<Set<number>>(new Set());
  readonly soles = soles;

  readonly pagos = computed(() => [
    ...this.compras().filter((c) => c.pagado > 0).map((c) => ({
      clave: 'c' + c.id, id: c.id, tipo: 'compra' as const, prov: c.proveedor_id, fecha: c.fecha, monto: c.pagado,
      sub: `compra del ${diaCorto(c.fecha)} · ${c.metodo === 'yape' ? 'Yape' : 'efectivo'}${c.debe > 0 ? ' · quedó debiendo ' + soles(c.debe) : ''}`,
      revision: (c as Compra & { revision?: Revision }).revision ?? null,
    })),
    ...this.pagosProv().map((p) => ({
      clave: 'p' + p.id, id: p.id, tipo: 'pago' as const, prov: p.proveedor_id, fecha: p.fecha, monto: p.monto,
      sub: `pago a cuenta del ${diaCorto(p.fecha)} · ${p.metodo === 'yape' ? 'Yape' : 'efectivo'}`, revision: p.revision ?? null,
    })),
  ].sort((a, b) => (a.revision ? 1 : 0) - (b.revision ? 1 : 0) || b.fecha.localeCompare(a.fecha)));

  nombreProv(id: number): string { return this.provs().find((p) => p.id === id)?.nombre ?? 'Proveedor'; }
  /** Entradas, salidas y diferencia de cada caja, por fecha. */
  readonly resumenes = computed(() => new Map(this.cajas().map((c) => {
    const delDia = <T extends { fecha: string }>(l: T[]) => l.filter((x) => x.fecha === c.fecha);
    const gastos = delDia(this.gastos());
    const compras = delDia(this.compras());
    const pagosProveedores = delDia(this.pagosProv());
    const movs = movimientosCaja({ ventas: delDia(this.ventas()), pagos: delDia(this.pagosClientes()), gastos, compras, pagosProveedores });
    const deberia = c.sencillo_inicial + movs.reduce((a, m) => a + m.monto, 0);
    const proveedores = [...compras.map((x) => ({ ...x, monto: x.pagado })), ...pagosProveedores]
      .filter((x) => x.metodo === 'efectivo' && x.monto > 0);
    return [c.fecha, {
      movs, deberia,
      diferencia: c.contado === null ? null : c.contado - deberia,
      detalle: [
        ...gastos.map((g) => ({ txt: g.descripcion ?? 'Gasto', monto: g.monto })),
        ...proveedores.map((x) => ({ txt: 'A ' + this.nombreProv(x.proveedor_id), monto: x.monto })),
      ],
    }] as const;
  })));
  signo(n: number): string { return (n < -0.004 ? '− ' : '+ ') + soles(Math.abs(n)); }
  diaLargo = diaLargo;

  alternar(id: number): void {
    const s = new Set(this.abiertos());
    if (s.has(id)) s.delete(id); else s.add(id);
    this.abiertos.set(s);
  }

  async revisar(p: { id: number; tipo: 'compra' | 'pago' }, r: 'si_pago' | 'no_cuadra'): Promise<void> {
    try {
      if (p.tipo === 'compra') await this.api.revisarCompra(p.id, r); else await this.api.revisarPagoProveedor(p.id, r);
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  async recibir(c: CajaFila): Promise<void> {
    try { await this.api.recibirCaja(c.id); await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  async ngOnInit(): Promise<void> { await this.cargar(); }
  private async cargar(): Promise<void> {
    try {
      const hoy = hoyISO();
      const [c, p, pr, cj, v, pc, g] = await Promise.all([
        this.mercado.compras(this.desde, hoy), this.mercado.pagosProveedores(this.desde, hoy), this.mercado.proveedores(),
        this.api.cajas(this.desde), this.mercado.ventas(this.desde, hoy, { origen: 'mercado' }),
        this.mercado.pagosClientes(this.desde, hoy), this.mercado.gastos(this.desde, hoy),
      ]);
      this.compras.set(c); this.pagosProv.set(p); this.provs.set(pr); this.cajas.set(cj); this.ventas.set(v);
      this.pagosClientes.set(pc); this.gastos.set(g);
    } catch (e) { this.mostrar(e); }
  }
  private mostrar(e: unknown): void { this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
