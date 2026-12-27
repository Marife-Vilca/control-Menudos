import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { diaCorto, hoyISO } from '../../shared/fechas';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { Producto } from '../camal/camal.service';
import { Atajo, MercadoService, Venta } from './mercado.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

type Modo = 'soles' | 'kilo' | 'varias';

@Component({
  selector: 'app-mercado-menor',
  templateUrl: './menor.page.html',
  styleUrls: ['./mercado.scss', './menor.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class MenorPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);

  readonly hoy = hoyISO();
  readonly modo = signal<Modo>('soles');
  readonly rapidos = signal<Atajo[]>([]);
  readonly editando = signal(false);
  readonly display = signal('');
  readonly productos = signal<Producto[]>([]);
  readonly prodKilo = signal<Producto | null>(null);
  readonly kKg = signal('');
  readonly kPrecio = signal('');
  readonly carrito = signal<{ p: Producto; kg: string; soles: string }[]>([]);
  readonly ventas = signal<Venta[]>([]);
  /** Día que se está mirando en la lista. */
  readonly dia = signal(this.hoy);
  readonly edicion = signal<{ id: number; montos: string[] } | null>(null);

  readonly soles = soles;
  readonly diaCorto = diaCorto;
  readonly teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  readonly kTotal = computed(() => (leerNumero(this.kKg()) ?? 0) * (leerNumero(this.kPrecio()) ?? 0));
  readonly vTotal = computed(() => this.carrito().reduce((a, c) => a + (leerNumero(c.soles) ?? 0), 0));
  readonly totalDia = computed(() => this.ventas().reduce((a, v) => a + v.total, 0));

  private readonly borrador = borrador('mercado.menor', {
    modo: this.modo,
    display: this.display,
    prodKilo: this.prodKilo,
    kKg: this.kKg,
    kPrecio: this.kPrecio,
    carrito: this.carrito,
    dia: this.dia,
  });

  async ngOnInit(): Promise<void> {
    try {
      const [r, p] = await Promise.all([this.api.atajos('menor'), this.api.productos()]);
      this.rapidos.set(r);
      this.productos.set(p.filter((x) => x.activo));
      const porKilo = this.productos().find((x) => x.cobra_por === 'kilo') ?? this.productos()[0] ?? null;
      this.elegirKilo(porKilo);
      this.borrador.restaurar();
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  hora(v: Venta): string {
    return new Date(v.created_at).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
  }
  detalle(v: Venta): string {
    return v.venta_lineas.map((l) => (l.productos?.nombre ?? l.descripcion ?? '') + (l.kilos ? ` ${l.kilos} kg` : '')).join(' + ');
  }
  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  tecla(k: string): void {
    const d = this.display();
    if (k === '⌫') return this.display.set(d.slice(0, -1));
    if (k === '.' && d.includes('.')) return;
    if (d.includes('.') && d.split('.')[1].length >= 2) return;
    if (d.length >= 7) return;
    this.display.set(d + k);
  }

  elegirKilo(p: Producto | null): void {
    this.prodKilo.set(p);
    this.kPrecio.set(p?.precio_base ? p.precio_base.toFixed(2) : '');
  }

  async editarRapido(r: Atajo, v: string): Promise<void> {
    const n = leerNumero(v);
    if (!n || n <= 0) return;
    try {
      await this.api.actualizarAtajo(r.id, { monto: n });
      this.rapidos.set(this.rapidos().map((x) => (x.id === r.id ? { ...x, monto: n } : x)));
    } catch (e) { this.mostrar(e); }
  }

  anotarSoles(monto?: number): Promise<void> {
    const n = monto ?? leerNumero(this.display()) ?? 0;
    return this.anotar(n, [{ producto_id: null, descripcion: 'Venta por soles', kilos: null, precio_kg: null, monto: n }], () => this.display.set(''));
  }

  anotarKilo(): Promise<void> {
    const p = this.prodKilo();
    const n = Math.round(this.kTotal() * 100) / 100;
    if (!p) return Promise.resolve(this.avisos.error('Elige el producto.'));
    return this.anotar(n, [{ producto_id: p.id, descripcion: null, kilos: leerNumero(this.kKg()), precio_kg: leerNumero(this.kPrecio()), monto: n }], () => this.kKg.set(''));
  }

  anotarVarias(): Promise<void> {
    const lineas = this.carrito().filter((c) => (leerNumero(c.soles) ?? 0) > 0)
      .map((c) => ({ producto_id: c.p.id, descripcion: null, kilos: leerNumero(c.kg), precio_kg: null, monto: leerNumero(c.soles)! }));
    return this.anotar(lineas.reduce((a, l) => a + l.monto, 0), lineas, () => this.carrito.set([]));
  }

  async verDia(fecha: string): Promise<void> {
    this.dia.set(fecha || this.hoy);
    this.edicion.set(null);
    try { await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  editar(v: Venta): void {
    this.edicion.set({ id: v.id, montos: v.venta_lineas.map((l) => l.monto.toFixed(2)) });
  }
  cambiarMonto(i: number, monto: string): void {
    this.edicion.update((e) => e && { ...e, montos: e.montos.map((m, j) => (j === i ? monto : m)) });
  }

  async guardarEdicion(v: Venta): Promise<void> {
    const montos = this.edicion()?.montos.map((m) => leerNumero(m) ?? 0) ?? [];
    if (montos.some((m) => !(m > 0))) return this.avisos.error('Escribe todos los montos.');
    const lineas = v.venta_lineas.map(({ producto_id, descripcion, kilos, precio_kg }, i) => ({
      producto_id, descripcion, kilos, monto: montos[i],
      // Si se cambió el total a mano, el precio por kilo ya no corresponde.
      precio_kg: montos[i] === v.venta_lineas[i].monto ? precio_kg : null,
    }));
    try {
      const total = montos.reduce((a, m) => a + m, 0);
      await this.api.editarVenta(v.id, { cliente_id: null, fecha: v.fecha, pasaje: 0, metodo: 'efectivo', pagado: total }, lineas);
      this.edicion.set(null);
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  async borrar(v: Venta): Promise<void> {
    if (!confirm(`¿Eliminar la venta de ${soles(v.total)}?`)) return;
    try { await this.api.borrarVenta(v.id); await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  agregarCarrito(p: Producto): void { this.carrito.set([...this.carrito(), { p, kg: '', soles: '' }]); }
  cambiarCarrito(i: number, patch: Partial<{ kg: string; soles: string }>): void {
    this.carrito.set(this.carrito().map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }
  quitarCarrito(i: number): void { this.carrito.set(this.carrito().filter((_, j) => j !== i)); }

  private async anotar(total: number, lineas: Parameters<MercadoService['crearVenta']>[1], limpiar: () => void): Promise<void> {
    if (!(total > 0)) return this.avisos.error('Escribe el monto.');
    try {
      await this.api.crearVenta({ tipo: 'menor', cliente_id: null, fecha: this.hoy, pasaje: 0, total, pagado: total, metodo: 'efectivo' }, lineas);
      limpiar();
      this.dia.set(this.hoy);
      this.avisos.ok(`Anotado: S/ ${plano(total)}`);
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  private async cargar(): Promise<void> {
    const v = await this.api.ventas(this.dia(), this.dia(), { origen: 'mercado', tipo: 'menor' });
    this.ventas.set(v.reverse());
  }
  private mostrar(e: unknown): void { this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
