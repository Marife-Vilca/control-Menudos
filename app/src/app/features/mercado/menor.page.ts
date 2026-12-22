import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { hoyISO } from '../../shared/fechas';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { Producto } from '../camal/camal.service';
import { Atajo, MercadoService, Venta } from './mercado.service';

type Modo = 'soles' | 'kilo' | 'varias';

@Component({
  selector: 'app-mercado-menor',
  templateUrl: './menor.page.html',
  styleUrls: ['./mercado.scss', './menor.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class MenorPage implements OnInit {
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
  readonly error = signal<string | null>(null);
  readonly ok = signal<string | null>(null);

  readonly soles = soles;
  readonly teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];
  readonly kTotal = computed(() => (leerNumero(this.kKg()) ?? 0) * (leerNumero(this.kPrecio()) ?? 0));
  readonly vTotal = computed(() => this.carrito().reduce((a, c) => a + (leerNumero(c.soles) ?? 0), 0));
  readonly totalDia = computed(() => this.ventas().reduce((a, v) => a + v.total, 0));

  async ngOnInit(): Promise<void> {
    try {
      const [r, p] = await Promise.all([this.api.atajos('menor'), this.api.productos()]);
      this.rapidos.set(r);
      this.productos.set(p.filter((x) => x.activo));
      const porKilo = this.productos().find((x) => x.cobra_por === 'kilo') ?? this.productos()[0] ?? null;
      this.elegirKilo(porKilo);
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
      await this.api.guardarAtajo(r.id, n);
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
    if (!p) return Promise.resolve(this.error.set('Elige el producto.'));
    return this.anotar(n, [{ producto_id: p.id, descripcion: null, kilos: leerNumero(this.kKg()), precio_kg: leerNumero(this.kPrecio()), monto: n }], () => this.kKg.set(''));
  }

  anotarVarias(): Promise<void> {
    const lineas = this.carrito().filter((c) => (leerNumero(c.soles) ?? 0) > 0)
      .map((c) => ({ producto_id: c.p.id, descripcion: null, kilos: leerNumero(c.kg), precio_kg: null, monto: leerNumero(c.soles)! }));
    return this.anotar(lineas.reduce((a, l) => a + l.monto, 0), lineas, () => this.carrito.set([]));
  }

  async borrar(v: Venta): Promise<void> {
    try { await this.api.borrarVenta(v.id); await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  agregarCarrito(p: Producto): void { this.carrito.set([...this.carrito(), { p, kg: '', soles: '' }]); }
  cambiarCarrito(i: number, patch: Partial<{ kg: string; soles: string }>): void {
    this.carrito.set(this.carrito().map((c, j) => (j === i ? { ...c, ...patch } : c)));
  }
  quitarCarrito(i: number): void { this.carrito.set(this.carrito().filter((_, j) => j !== i)); }

  private async anotar(total: number, lineas: Parameters<MercadoService['crearVenta']>[1], limpiar: () => void): Promise<void> {
    if (!(total > 0)) return this.error.set('Escribe el monto.');
    this.error.set(null);
    try {
      await this.api.crearVenta({ tipo: 'menor', cliente_id: null, fecha: this.hoy, pasaje: 0, total, pagado: total, metodo: 'efectivo' }, lineas);
      limpiar();
      this.ok.set(`Anotado: S/ ${plano(total)}`);
      setTimeout(() => this.ok.set(null), 2000);
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  private async cargar(): Promise<void> {
    const v = await this.api.ventas(this.hoy, this.hoy, { origen: 'mercado', tipo: 'menor' });
    this.ventas.set(v.reverse());
  }
  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
