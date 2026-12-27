import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, hoyISO } from '../../shared/fechas';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { Producto } from '../camal/camal.service';
import { Compra, MercadoService, Metodo, PagoProveedor, ProveedorM } from './mercado.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

interface Linea { nombre: string; modo: 'monto' | 'kilo'; soles: string; kg: string; precio: string }

@Component({
  selector: 'app-mercado-compras',
  imports: [FormsModule, AvatarComponent],
  templateUrl: './compras.page.html',
  styleUrl: './mercado.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class ComprasPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);
  private readonly router = inject(Router);

  readonly hoy = hoyISO();
  readonly provs = signal<ProveedorM[]>([]);
  readonly compras = signal<Compra[]>([]);
  readonly pagos = signal<PagoProveedor[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly prov = signal<number | null>(null);
  readonly lineas = signal<Linea[]>([]);
  readonly descs = signal<{ c: string; m: string }[]>([]);
  readonly metodo = signal<Metodo>('no_pago');
  readonly pago = signal('');
  readonly nuevo = signal(false);
  readonly guardando = signal(false);
  readonly editandoId = signal<number | null>(null);
  /** Día que se está mirando en la lista de compras. */
  readonly dia = signal(this.hoy);
  readonly diaCorto = diaCorto;
  readonly comprasDia = computed(() => this.compras().filter((c) => c.fecha === this.dia()));
  nombreNuevo = '';
  readonly soles = soles;
  readonly plano = plano;

  readonly provActual = computed(() => this.provs().find((p) => p.id === this.prov()) ?? null);
  readonly debeA = (id: number) => Math.max(0,
    this.compras().filter((c) => c.proveedor_id === id && c.id !== this.editandoId()).reduce((a, c) => a + c.debe, 0) - this.pagos().filter((p) => p.proveedor_id === id).reduce((a, p) => a + p.monto, 0));
  readonly totalLinea = (l: Linea) => (l.modo === 'kilo' ? (leerNumero(l.kg) ?? 0) * (leerNumero(l.precio) ?? 0) : leerNumero(l.soles) ?? 0);
  readonly descTotal = computed(() => this.descs().reduce((a, d) => a + (leerNumero(d.m) ?? 0), 0));
  readonly total = computed(() => Math.max(0, this.lineas().reduce((a, l) => a + this.totalLinea(l), 0) - this.descTotal()));
  readonly antes = computed(() => (this.prov() ? this.debeA(this.prov()!) : 0));
  readonly pagado = computed(() => (this.metodo() === 'no_pago' ? 0 : this.pago() === '' ? this.total() : leerNumero(this.pago()) ?? 0));
  readonly queda = computed(() => Math.max(0, this.total() + this.antes() - this.pagado()));
  readonly nota = computed(() => this.metodo() === 'efectivo' ? 'El efectivo sale de la caja de hoy.' : this.metodo() === 'yape' ? 'Pagaste con Yape.' : 'Queda como deuda con la fecha de hoy.');

  private readonly borrador = borrador('mercado.compras', {
    prov: this.prov,
    lineas: this.lineas,
    descs: this.descs,
    metodo: this.metodo,
    pago: this.pago,
    dia: this.dia,
  }, () => !this.editandoId());

  async ngOnInit(): Promise<void> {
    try {
      const [p, pr] = await Promise.all([this.api.proveedores(), this.api.productos()]);
      this.provs.set(p);
      this.productos.set(pr.filter((x) => x.activo));
      if (p.length) this.prov.set(p[0].id);
      this.borrador.restaurar();
      await this.cargarDeudas();
    } catch (e) { this.mostrar(e); }
  }

  val(e: Event): string { return (e.target as HTMLInputElement).value; }
  agregar(p: Producto): void { this.lineas.set([...this.lineas(), { nombre: p.nombre, modo: 'monto', soles: '', kg: '', precio: '' }]); }
  cambiar(i: number, patch: Partial<Linea>): void { this.lineas.set(this.lineas().map((l, j) => (j === i ? { ...l, ...patch } : l))); }
  quitar(i: number): void { this.lineas.set(this.lineas().filter((_, j) => j !== i)); }
  agregarDesc(): void { this.descs.set([...this.descs(), { c: '', m: '' }]); }
  cambiarDesc(i: number, patch: Partial<{ c: string; m: string }>): void { this.descs.set(this.descs().map((d, j) => (j === i ? { ...d, ...patch } : d))); }
  quitarDesc(i: number): void { this.descs.set(this.descs().filter((_, j) => j !== i)); }
  elegirMetodo(m: Metodo): void { this.metodo.set(m); this.pago.set(''); }

  nombreProv(id: number): string { return this.provs().find((p) => p.id === id)?.nombre ?? 'Proveedor'; }
  verDia(fecha: string): void { this.dia.set(fecha || this.hoy); }

  editar(c: Compra): void {
    this.editandoId.set(c.id);
    this.prov.set(c.proveedor_id);
    this.lineas.set(c.compra_lineas.map((l): Linea => ({
      nombre: l.descripcion,
      modo: l.precio_kg !== null ? 'kilo' : 'monto',
      soles: l.monto.toFixed(2),
      kg: l.kilos ? String(l.kilos) : '',
      precio: l.precio_kg !== null ? l.precio_kg.toFixed(2) : '',
    })));
    this.descs.set(c.descuento > 0 ? [{ c: c.descuento_texto ?? '', m: c.descuento.toFixed(2) }] : []);
    this.metodo.set(c.pagado > 0 ? c.metodo : 'no_pago');
    this.pago.set(c.pagado > 0 ? c.pagado.toFixed(2) : '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelarEdicion(): void {
    this.editandoId.set(null);
    this.lineas.set([]);
    this.descs.set([]);
    this.elegirMetodo('no_pago');
  }

  async eliminar(c: Compra): Promise<void> {
    if (!confirm(`¿Eliminar la compra de ${soles(c.monto)} a ${this.nombreProv(c.proveedor_id)}? Los pagos a cuenta que anotaste aparte se mantienen.`)) return;
    try {
      await this.api.borrarCompra(c.id);
      if (this.editandoId() === c.id) this.cancelarEdicion();
      this.avisos.ok('Compra eliminada.');
      await this.cargarDeudas();
    } catch (e) { this.mostrar(e); }
  }

  async crearProveedor(): Promise<void> {
    const n = this.nombreNuevo.trim();
    if (!n) return;
    try {
      const p = await this.api.crearProveedor(n);
      this.provs.set([...this.provs(), p].sort((a, b) => a.nombre.localeCompare(b.nombre)));
      this.prov.set(p.id);
      this.nombreNuevo = '';
      this.nuevo.set(false);
    } catch (e) { this.mostrar(e); }
  }

  async guardar(): Promise<void> {
    const p = this.provActual();
    if (!p) return this.avisos.error('Elige a quién le compraste.');
    const lineas = this.lineas().filter((l) => this.totalLinea(l) > 0);
    if (!lineas.length) return this.avisos.error('Agrega lo que compraste con su monto.');
    this.guardando.set(true);
    try {
      const descs = this.descs().filter((d) => (leerNumero(d.m) ?? 0) > 0);
      const datos = {
        proveedor_id: p.id, monto: this.total(), pagado: Math.min(this.total(), this.pagado()), metodo: this.metodo(),
        descuento: this.descTotal(), descuento_texto: descs.map((d) => d.c.trim()).filter(Boolean).join(', ') || null,
      };
      const detalle = lineas.map((l) => ({ descripcion: l.nombre, kilos: leerNumero(l.kg), precio_kg: l.modo === 'kilo' ? leerNumero(l.precio) : null, monto: Math.round(this.totalLinea(l) * 100) / 100 }));
      const editId = this.editandoId();
      if (editId) {
        await this.api.editarCompra(editId, datos, detalle);
        this.cancelarEdicion();
        this.avisos.ok('Compra actualizada.');
        await this.cargarDeudas();
        return;
      }
      await this.api.crearCompra({ fecha: this.hoy, ...datos }, detalle);
      // Si pagó más que esta compra, lo demás va a lo que le debías.
      const extra = this.pagado() - this.total();
      if (extra > 0.004 && this.metodo() !== 'no_pago') {
        await this.api.pagarProveedor({ proveedor_id: p.id, fecha: this.hoy, monto: Math.round(extra * 100) / 100, metodo: this.metodo() as 'yape' | 'efectivo' });
      }
      this.cancelarEdicion();
      await this.router.navigate(['/mercado/cuentas']);
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  private async cargarDeudas(): Promise<void> {
    const [c, pg] = await Promise.all([this.api.compras(null, this.hoy), this.api.pagosProveedores(null, this.hoy)]);
    this.compras.set(c);
    this.pagos.set(pg);
  }
  private mostrar(e: unknown): void { this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
