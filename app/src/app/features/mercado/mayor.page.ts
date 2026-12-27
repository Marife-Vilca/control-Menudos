import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { OpcionCliente, SelectorClienteComponent } from '../../shared/components/selector-cliente.component';
import { TicketManoComponent } from '../../shared/components/ticket-mano.component';
import { ddmm, diaCorto, diaLargo, hoyISO, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { Producto } from '../camal/camal.service';
import { ClienteM, MercadoService, Metodo, Saldo } from './mercado.service';
import { armarTicket } from './tickets';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

type ProductoLinea = Pick<Producto, 'nombre'> & { id: number | null };
interface Linea { p: ProductoLinea; modo: 'monto' | 'kilo'; soles: string; kg: string; precio: string }

@Component({
  selector: 'app-mercado-mayor',
  imports: [RouterLink, SelectorClienteComponent, TicketManoComponent],
  templateUrl: './mayor.page.html',
  styleUrl: './mercado.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class MayorPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly ticketCmp = viewChild(TicketManoComponent);

  readonly hoy = hoyISO();
  readonly editandoId = signal<number | null>(null);
  readonly fecha = signal(this.hoy);
  readonly fechaTxt = computed(() => diaLargo(this.fecha()));
  readonly clientes = signal<ClienteM[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly precios = signal<{ cliente_id: number; producto_id: number; precio: number }[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly cli = signal<number | null>(null);
  readonly lineas = signal<Linea[]>([]);
  readonly pasaje = signal('0.00');
  readonly anteriorManual = signal('');
  readonly guardarAnterior = signal(true);
  readonly descs = signal<{ c: string; m: string }[]>([]);
  readonly incluirAnterior = signal(true);
  readonly metodo = signal<Metodo>('no_pago');
  readonly pago = signal('');
  readonly numero = signal(1);
  readonly guardando = signal(false);

  readonly cliente = computed(() => this.clientes().find((c) => c.id === this.cli()) ?? null);
  readonly saldosCliente = computed(() => {
    const id = this.cli();
    // Al editar, el ticket es solo de esa venta: no se muestra lo anterior.
    if (!id || this.editandoId()) return [];
    return this.saldos().filter((s) => s.cliente_id === id && s.debe > 0.004).sort((a, b) => a.fecha.localeCompare(b.fecha));
  });
  readonly anteriorCliente = computed(() => this.saldosCliente().reduce((a, s) => a + s.debe, 0));
  readonly anteriorManualNum = computed(() => Math.max(0, leerNumero(this.anteriorManual()) ?? 0));
  readonly totalLinea = (l: Linea) => (l.modo === 'kilo' ? (leerNumero(l.kg) ?? 0) * (leerNumero(l.precio) ?? 0) : leerNumero(l.soles) ?? 0);
  readonly total = computed(() => this.lineas().reduce((a, l) => a + this.totalLinea(l), 0) + (leerNumero(this.pasaje()) ?? 0)
    - this.descs().reduce((a, d) => a + (leerNumero(d.m) ?? 0), 0));
  readonly pagado = computed(() => (this.metodo() === 'no_pago' ? 0 : this.pago() === '' ? this.total() : leerNumero(this.pago()) ?? 0));
  /** El Yape no cuenta como pagado hasta que Especial lo confirme. */
  private readonly cobrado = computed(() => (this.metodo() === 'efectivo' ? this.pagado() : 0));
  readonly ticket = computed(() => {
    const anterior = (this.incluirAnterior() ? this.anteriorCliente() : 0) + this.anteriorManualNum();
    const t = armarTicket([{
      pasaje: leerNumero(this.pasaje()) ?? 0,
      venta_lineas: this.lineas().map((l) => ({ producto_id: l.p.id, descripcion: l.p.nombre, kilos: leerNumero(l.kg), precio_kg: null, monto: this.totalLinea(l) })),
      venta_descuentos: this.descs().filter((d) => (leerNumero(d.m) ?? 0) > 0).map((d) => ({ texto: d.c, monto: leerNumero(d.m)! })),
    }], {
      anterior,
      pagos: this.cobrado() > 0 && this.cobrado() < this.total() + anterior - 0.004 ? [{ txt: 'pagó', monto: this.cobrado() }] : [],
      metodo: 'en efectivo',
    });
    // Sin efectivo recibido, el ticket siempre sale como deuda.
    if (this.metodo() !== 'efectivo') {
      t.debe = t.total;
      t.estado = { txt: 'Debe', sub: this.metodo() === 'yape' ? '· Yape pendiente' : '', monto: t.total };
    }
    return t;
  });
  readonly nota = computed(() => this.metodo() === 'yape' ? 'Queda como deuda hasta que Especial confirme que el Yape llegó.'
    : this.metodo() === 'efectivo' ? 'El efectivo entra a la caja de hoy.' : 'Todo queda como deuda con la fecha de hoy.');
  readonly ddmm = ddmm;
  readonly diaCorto = diaCorto;
  readonly plano = plano;
  readonly soles = soles;

  readonly opciones = computed<OpcionCliente[]>(() => this.clientes().map((c) => {
    const debe = this.debeCliente(c.id);
    return { id: c.id, nombre: c.nombre, color: c.color, detalle: (c.paga === 'semana' ? 'cuenta semanal' : 'paga al día') + (debe > 0.004 ? ' · debe ' + soles(debe) : '') };
  }));

  elegirPorId(id: number): void {
    const c = this.clientes().find((x) => x.id === id);
    if (c) this.elegir(c);
  }

  private debeCliente(id: number): number {
    return this.saldos().filter((s) => s.cliente_id === id).reduce((a, s) => a + s.debe, 0);
  }

  private readonly borrador = borrador('mercado.mayor', {
    cli: this.cli,
    lineas: this.lineas,
    pasaje: this.pasaje,
    anteriorManual: this.anteriorManual,
    guardarAnterior: this.guardarAnterior,
    descs: this.descs,
    incluirAnterior: this.incluirAnterior,
    metodo: this.metodo,
    pago: this.pago,
  }, () => !this.editandoId());

  ngOnInit(): void {
    // La misma pantalla sirve para anotar y para editar (?editar=ID).
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((q) => void this.cargar(Number(q.get('editar')) || null));
  }

  private async cargar(editar: number | null): Promise<void> {
    this.limpiar();
    try {
      const [c, p, pr, v, s] = await Promise.all([this.api.clientes(), this.api.productos(), this.api.preciosEspeciales(),
        this.api.ventas(this.hoy, this.hoy, { origen: 'mercado', tipo: 'mayor' }), this.api.saldos()]);
      this.clientes.set(c.filter((x) => x.activo));
      this.productos.set(p.filter((x) => x.activo));
      this.precios.set(pr);
      this.saldos.set(s);
      this.numero.set(v.length + 1);
      if (editar) await this.cargarEdicion(editar, c);
      else {
        if (this.clientes().length) this.elegir(this.clientes()[0]);
        this.borrador.restaurar();
      }
    } catch (e) { this.mostrar(e); }
  }

  private limpiar(): void {
    this.editandoId.set(null);
    this.fecha.set(this.hoy);
    this.lineas.set([]);
    this.descs.set([]);
    this.anteriorManual.set('');
    this.metodo.set('no_pago');
    this.pago.set('');
  }

  private async cargarEdicion(id: number, clientes: ClienteM[]): Promise<void> {
    const [[v], yape] = await Promise.all([this.api.ventasPorIds([id]), this.api.yapeAlVender(id)]);
    if (!v) return this.avisos.error('No encontré ese ticket.');
    // Un cliente desactivado igual debe aparecer al editar su ticket.
    const suyo = clientes.find((x) => x.id === v.cliente_id);
    if (suyo && !suyo.activo) this.clientes.update((l) => [suyo, ...l]);
    this.editandoId.set(v.id);
    this.numero.set(v.id);
    this.cli.set(v.cliente_id);
    this.fecha.set(v.fecha);
    this.pasaje.set(v.pasaje.toFixed(2));
    this.lineas.set(v.venta_lineas.map((l): Linea => ({
      p: { id: l.producto_id, nombre: l.productos?.nombre ?? l.descripcion ?? 'Producto' },
      modo: l.precio_kg !== null ? 'kilo' : 'monto',
      soles: l.monto.toFixed(2),
      kg: l.kilos ? String(l.kilos) : '',
      precio: l.precio_kg !== null ? l.precio_kg.toFixed(2) : '',
    })));
    this.descs.set(v.venta_descuentos.map((d) => ({ c: d.texto, m: d.monto.toFixed(2) })));
    const monto = yape ?? v.pagado;
    this.metodo.set(yape !== null ? 'yape' : v.pagado > 0 ? v.metodo : 'no_pago');
    this.pago.set(monto > 0 ? monto.toFixed(2) : '');
  }

  cancelar(): Promise<boolean> {
    return this.router.navigate(['/mercado/cuentas'], { queryParams: { cliente: this.cli() } });
  }

  elegir(c: ClienteM): void {
    this.cli.set(c.id);
    // Al editar se respeta el pasaje que ya tenía el ticket.
    if (!this.editandoId()) this.pasaje.set(c.pasaje.toFixed(2));
  }

  agregar(p: Producto): void {
    const especial = this.precios().find((x) => x.cliente_id === this.cli() && x.producto_id === p.id)?.precio;
    const precio = especial ?? (p.precio_base || null);
    this.lineas.set([...this.lineas(), { p, modo: 'monto', soles: '', kg: '', precio: precio ? precio.toFixed(2) : '' }]);
  }
  cambiar(i: number, patch: Partial<Linea>): void {
    this.lineas.set(this.lineas().map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }
  quitar(i: number): void { this.lineas.set(this.lineas().filter((_, j) => j !== i)); }
  agregarDesc(): void { this.descs.set([...this.descs(), { c: '', m: '' }]); }
  cambiarDesc(i: number, patch: Partial<{ c: string; m: string }>): void {
    this.descs.set(this.descs().map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }
  quitarDesc(i: number): void { this.descs.set(this.descs().filter((_, j) => j !== i)); }
  elegirMetodo(m: Metodo): void { this.metodo.set(m); this.pago.set(''); }
  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  async imagen(): Promise<void> {
    const el = this.ticketCmp()?.el.nativeElement as HTMLElement | undefined;
    if (el) await guardarComoImagen(el, `venta-${this.cliente()?.nombre ?? ''}-${this.fecha()}`).catch(() => this.avisos.error('No se pudo crear la imagen.'));
  }

  async guardar(): Promise<void> {
    const c = this.cliente();
    if (!c) return this.avisos.error('Elige el cliente.');
    const lineas = this.lineas().filter((l) => this.totalLinea(l) > 0);
    const antManual = this.anteriorManualNum();
    const editId = this.editandoId();
    const anotarAnterior = !editId && this.guardarAnterior() && antManual > 0.004;
    if (!lineas.length && !anotarAnterior) return this.avisos.error('Agrega lo que lleva con su monto o el saldo anterior.');
    this.guardando.set(true);
    try {
      if (anotarAnterior) {
        const montoAnt = Math.round(antManual * 100) / 100;
        await this.api.crearVenta(
          { tipo: 'mayor', cliente_id: c.id, fecha: sumarDias(this.hoy, -1), pasaje: 0, total: montoAnt, pagado: 0, metodo: 'no_pago' },
          [{ producto_id: null, descripcion: 'Saldo anterior', kilos: null, precio_kg: null, monto: montoAnt }],
        );
      }
      if (lineas.length) {
        const total = Math.max(0, this.total());
        const pasaje = leerNumero(this.pasaje()) ?? 0;
        const detalle = lineas.map((l) => ({
          producto_id: l.p.id, descripcion: l.p.id ? null : l.p.nombre, kilos: leerNumero(l.kg),
          precio_kg: l.modo === 'kilo' ? leerNumero(l.precio) : null, monto: Math.round(this.totalLinea(l) * 100) / 100,
        }));
        const descuentos = this.descs().filter((d) => (leerNumero(d.m) ?? 0) > 0)
          .map((d) => ({ texto: d.c.trim() || 'descuento', monto: leerNumero(d.m)! }));
        const pago = { pagado: Math.min(total, this.pagado()), metodo: this.metodo() };
        if (editId) await this.api.editarVenta(editId, { cliente_id: c.id, fecha: this.fecha(), pasaje, ...pago }, detalle, descuentos);
        else await this.api.crearVenta({ tipo: 'mayor', cliente_id: c.id, fecha: this.hoy, pasaje, total, ...pago }, detalle, descuentos);
      }
      this.limpiar();
      await this.router.navigate(['/mercado/cuentas'], { queryParams: { cliente: c.id } });
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  private mostrar(e: unknown): void { this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
