import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { KeyValuePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaLargo, hoyISO } from '../../shared/fechas';
import { fraccion, leerNumero } from '../../shared/numeros';
import { CamalService, Cliente, Pedido, Producto } from './camal.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

interface LineaEdit { id?: number; producto_id: number; pide: string; le_doy: number }

@Component({
  selector: 'app-camal-reparto',
  imports: [FormsModule, AvatarComponent, KeyValuePipe],
  templateUrl: './reparto.page.html',
  styleUrl: './reparto.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class RepartoPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly camal = inject(CamalService);

  readonly fecha = signal(hoyISO());
  readonly llegaron = signal(0);
  readonly toro = signal(0);
  readonly productos = signal<Producto[]>([]);
  readonly clientes = signal<Cliente[]>([]);
  readonly ajustes = signal<{ producto_id: number; piezas: number }[]>([]);
  readonly pedidos = signal<Pedido[]>([]);
  readonly cambios = signal<Record<number, number>>({});
  readonly nuevo = signal(false);
  readonly guardando = signal(false);

  nuevoCliente: number | null = null;
  nuevoNombre = '';
  nuevasLineas: LineaEdit[] = [];

  readonly fraccion = fraccion;
  readonly fechaTxt = computed(() => diaLargo(this.fecha()));
  readonly vaca = computed(() => Math.max(0, this.llegaron() - this.toro()));

  readonly leDoy = (lineaId: number, actual: number) => this.cambios()[lineaId] ?? actual;

  readonly stock = computed(() => {
    const menudos = this.llegaron();
    return this.productos().map((p) => {
      const entra = menudos * p.piezas_por_menudo;
      const aj = this.ajustes().filter((a) => a.producto_id === p.id).reduce((s, a) => s + a.piezas, 0);
      const dado = this.pedidos().flatMap((pe) => pe.pedido_lineas).filter((l) => l.producto_id === p.id)
        .reduce((s, l) => s + this.leDoy(l.id!, l.le_doy), 0);
      return { p, quedan: entra + aj - dado, aj };
    });
  });

  nombreProducto(id: number): string {
    return this.productos().find((p) => p.id === id)?.nombre ?? '';
  }
  partes(id: number): number {
    return this.productos().find((p) => p.id === id)?.se_parte_en ?? 1;
  }

  private readonly borrador = borrador('camal.reparto', {
    fecha: this.fecha,
    cambios: this.cambios,
    nuevo: this.nuevo,
    nuevoCliente: { leer: () => this.nuevoCliente, poner: (v: typeof this.nuevoCliente) => (this.nuevoCliente = v) },
    nuevoNombre: { leer: () => this.nuevoNombre, poner: (v: typeof this.nuevoNombre) => (this.nuevoNombre = v) },
    nuevasLineas: { leer: () => this.nuevasLineas, poner: (v: typeof this.nuevasLineas) => (this.nuevasLineas = v) },
  });

  async ngOnInit(): Promise<void> {
    this.borrador.restaurar();
    await this.cargar();
  }

  async cambiarFecha(v: string): Promise<void> {
    if (!v) return;
    this.fecha.set(v);
    await this.cargar();
  }

  async cambiarToro(delta: number): Promise<void> {
    const t = Math.min(this.llegaron(), Math.max(0, this.toro() + delta));
    this.toro.set(t);
    try {
      await this.camal.guardarStockDia(this.fecha(), t, this.llegaron() - t);
    } catch (e) {
      this.mostrar(e);
    }
  }

  async ajustar(p: Producto, delta: number): Promise<void> {
    try {
      await this.camal.agregarAjuste(this.fecha(), p.id, delta, delta < 0 ? 'descartado' : 'agregado');
      this.ajustes.set(await this.camal.ajustes(this.fecha()));
    } catch (e) {
      this.mostrar(e);
    }
  }

  pasoLinea(lineaId: number, actual: number, partes: number, signo: number): void {
    const v = Math.max(0, Math.round((this.leDoy(lineaId, actual) + signo / partes) * 1000) / 1000);
    this.cambios.set({ ...this.cambios(), [lineaId]: v });
  }

  abrirNuevo(): void {
    this.nuevo.set(true);
    this.nuevoCliente = this.clientes()[0]?.id ?? null;
    this.nuevasLineas = this.productos().slice(0, 1).map((p) => ({ producto_id: p.id, pide: '', le_doy: 0 }));
  }

  agregarLinea(): void {
    this.nuevasLineas = [...this.nuevasLineas, { producto_id: this.productos()[0]?.id ?? 0, pide: '', le_doy: 0 }];
  }

  async guardarPedido(): Promise<void> {
    try {
      let cid = this.nuevoCliente;
      if (this.nuevoNombre.trim()) {
        const c = await this.camal.crearCliente(this.nuevoNombre.trim());
        cid = c.id;
      }
      if (!cid) return this.avisos.error('Elige o escribe el cliente.');
      const lineas = this.nuevasLineas
        .map((l) => {
          const n = leerNumero(l.pide.replace(/kg/i, ''));
          if (n === null || n <= 0) return null;
          const kilos = /kg/i.test(l.pide);
          return { producto_id: Number(l.producto_id), pide_cantidad: kilos ? null : n, pide_kg: kilos ? n : null, le_doy: kilos ? 0 : n };
        })
        .filter((x): x is NonNullable<typeof x> => !!x);
      if (!lineas.length) return this.avisos.error('Escribe lo que pidió (ej. 2 o 1.5 kg).');
      await this.camal.crearPedido(this.fecha(), cid, lineas);
      this.nuevo.set(false);
      this.nuevoNombre = '';
      await this.cargar();
    } catch (e) {
      this.mostrar(e);
    }
  }

  async guardarReparto(): Promise<void> {
    this.guardando.set(true);
    try {
      const lista = Object.entries(this.cambios()).map(([id, le_doy]) => ({ id: Number(id), le_doy }));
      await this.camal.guardarLeDoy(lista);
      this.cambios.set({});
      this.avisos.ok('Reparto guardado.');
      await this.cargar();
    } catch (e) {
      this.mostrar(e);
    } finally {
      this.guardando.set(false);
    }
  }

  pidio(l: { pide_cantidad: number | null; pide_kg: number | null }): string {
    return l.pide_kg ? `${l.pide_kg} kg` : String(l.pide_cantidad ?? '');
  }

  private async cargar(): Promise<void> {
    try {
      const f = this.fecha();
      const [dias, prods, clientes, aj, ped, st] = await Promise.all([
        this.camal.dias(f, f), this.camal.productos(), this.camal.clientes(),
        this.camal.ajustes(f), this.camal.pedidos(f), this.camal.stockDia(f),
      ]);
      const n = dias.reduce((a, d) => a + d.menudos.length, 0);
      this.llegaron.set(n);
      this.toro.set(Math.min(n, st?.toro ?? 0));
      this.productos.set(prods);
      this.clientes.set(clientes);
      this.ajustes.set(aj);
      this.pedidos.set(ped);
    } catch (e) {
      this.mostrar(e);
    }
  }

  private mostrar(e: unknown): void {
    this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.');
  }
}
