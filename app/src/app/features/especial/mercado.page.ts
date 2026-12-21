import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, diaLargo, hoyISO, sumarDias } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { Compra, MercadoService, PagoProveedor, ProveedorM, Venta } from '../mercado/mercado.service';
import { EspecialService } from './especial.service';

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
  private readonly api = inject(EspecialService);
  private readonly mercado = inject(MercadoService);

  readonly desde = sumarDias(hoyISO(), -14);
  readonly compras = signal<Compra[]>([]);
  readonly pagosProv = signal<(PagoProveedor & { revision?: Revision })[]>([]);
  readonly provs = signal<ProveedorM[]>([]);
  readonly cajas = signal<CajaFila[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly abiertos = signal<Set<number>>(new Set());
  readonly error = signal<string | null>(null);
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
  vendio(fecha: string): number { return this.ventas().filter((v) => v.fecha === fecha).reduce((a, v) => a + v.pagado, 0); }
  diaLargo = diaLargo;

  alternar(id: number): void {
    const s = new Set(this.abiertos());
    if (s.has(id)) s.delete(id); else s.add(id);
    this.abiertos.set(s);
  }

  async revisar(p: { id: number; tipo: 'compra' | 'pago' }, r: 'si_pago' | 'no_cuadra'): Promise<void> {
    this.error.set(null);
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
      const [c, p, pr, cj, v] = await Promise.all([
        this.mercado.compras(this.desde, hoy), this.mercado.pagosProveedores(this.desde, hoy), this.mercado.proveedores(),
        this.api.cajas(this.desde), this.mercado.ventas(this.desde, hoy, { origen: 'mercado' }),
      ]);
      this.compras.set(c); this.pagosProv.set(p); this.provs.set(pr); this.cajas.set(cj); this.ventas.set(v);
    } catch (e) { this.mostrar(e); }
  }
  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
