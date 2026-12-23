import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { TicketManoComponent } from '../../shared/components/ticket-mano.component';
import { ddmm, diaCorto, diaLargo, hoyISO, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { Producto } from '../camal/camal.service';
import { ClienteM, MercadoService, Metodo, Saldo } from './mercado.service';
import { armarTicket } from './tickets';

interface Linea { p: Producto; modo: 'monto' | 'kilo'; soles: string; kg: string; precio: string }

@Component({
  selector: 'app-mercado-mayor',
  imports: [RouterLink, AvatarComponent, TicketManoComponent],
  templateUrl: './mayor.page.html',
  styleUrl: './mercado.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class MayorPage implements OnInit {
  private readonly api = inject(MercadoService);
  private readonly router = inject(Router);
  private readonly ticketCmp = viewChild(TicketManoComponent);

  readonly hoy = hoyISO();
  readonly fechaTxt = diaLargo(this.hoy);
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
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);

  readonly cliente = computed(() => this.clientes().find((c) => c.id === this.cli()) ?? null);
  readonly saldosCliente = computed(() => {
    const id = this.cli();
    if (!id) return [];
    return this.saldos().filter((s) => s.cliente_id === id && s.debe > 0.004).sort((a, b) => a.fecha.localeCompare(b.fecha));
  });
  readonly anteriorCliente = computed(() => this.saldosCliente().reduce((a, s) => a + s.debe, 0));
  readonly anteriorManualNum = computed(() => Math.max(0, leerNumero(this.anteriorManual()) ?? 0));
  readonly totalLinea = (l: Linea) => (l.modo === 'kilo' ? (leerNumero(l.kg) ?? 0) * (leerNumero(l.precio) ?? 0) : leerNumero(l.soles) ?? 0);
  readonly total = computed(() => this.lineas().reduce((a, l) => a + this.totalLinea(l), 0) + (leerNumero(this.pasaje()) ?? 0)
    - this.descs().reduce((a, d) => a + (leerNumero(d.m) ?? 0), 0));
  readonly pagado = computed(() => (this.metodo() === 'no_pago' ? 0 : this.pago() === '' ? this.total() : leerNumero(this.pago()) ?? 0));
  readonly ticket = computed(() => {
    const anterior = (this.incluirAnterior() ? this.anteriorCliente() : 0) + this.anteriorManualNum();
    const t = armarTicket([{
      pasaje: leerNumero(this.pasaje()) ?? 0,
      venta_lineas: this.lineas().map((l) => ({ producto_id: l.p.id, descripcion: l.p.nombre, kilos: leerNumero(l.kg), precio_kg: null, monto: this.totalLinea(l) })),
      venta_descuentos: this.descs().filter((d) => (leerNumero(d.m) ?? 0) > 0).map((d) => ({ texto: d.c, monto: leerNumero(d.m)! })),
    }], {
      anterior,
      pagos: this.pagado() > 0 && this.pagado() < this.total() + anterior - 0.004 ? [{ txt: 'pagó', monto: this.pagado() }] : [],
      metodo: this.metodo() === 'yape' ? 'con Yape' : 'en efectivo',
    });
    if (this.metodo() === 'no_pago') t.estado = { txt: 'Debe', sub: '', monto: t.debe };
    return t;
  });
  readonly nota = computed(() => this.metodo() === 'yape' ? 'El Yape queda pendiente hasta que Especial le ponga check.'
    : this.metodo() === 'efectivo' ? 'El efectivo entra a la caja de hoy.' : 'Todo queda como deuda con la fecha de hoy.');
  readonly ddmm = ddmm;
  readonly diaCorto = diaCorto;
  readonly plano = plano;
  readonly soles = soles;

  debeCliente(id: number): number {
    return this.saldos().filter((s) => s.cliente_id === id).reduce((a, s) => a + s.debe, 0);
  }

  async ngOnInit(): Promise<void> {
    try {
      const [c, p, pr, v, s] = await Promise.all([this.api.clientes(), this.api.productos(), this.api.preciosEspeciales(),
        this.api.ventas(this.hoy, this.hoy, { origen: 'mercado', tipo: 'mayor' }), this.api.saldos()]);
      this.clientes.set(c.filter((x) => x.activo));
      this.productos.set(p.filter((x) => x.activo));
      this.precios.set(pr);
      this.saldos.set(s);
      this.numero.set(v.length + 1);
      if (this.clientes().length) this.elegir(this.clientes()[0]);
    } catch (e) { this.mostrar(e); }
  }

  elegir(c: ClienteM): void {
    this.cli.set(c.id);
    this.pasaje.set(c.pasaje.toFixed(2));
  }

  agregar(p: Producto): void {
    const especial = this.precios().find((x) => x.cliente_id === this.cli() && x.producto_id === p.id)?.precio;
    const precio = especial ?? (p.precio_base || null);
    const modo = p.cobra_por === 'kilo' ? 'kilo' : 'monto';
    this.lineas.set([...this.lineas(), { p, modo, soles: '', kg: '', precio: precio ? precio.toFixed(2) : '' }]);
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
    if (el) await guardarComoImagen(el, `venta-${this.cliente()?.nombre ?? ''}-${this.hoy}`).catch(() => this.error.set('No se pudo crear la imagen.'));
  }

  async guardar(): Promise<void> {
    const c = this.cliente();
    if (!c) return this.error.set('Elige el cliente.');
    const lineas = this.lineas().filter((l) => this.totalLinea(l) > 0);
    const antManual = this.anteriorManualNum();
    const anotarAnterior = this.guardarAnterior() && antManual > 0.004;
    if (!lineas.length && !anotarAnterior) return this.error.set('Agrega lo que lleva con su monto o el saldo anterior.');
    this.guardando.set(true);
    this.error.set(null);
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
        await this.api.crearVenta(
          { tipo: 'mayor', cliente_id: c.id, fecha: this.hoy, pasaje: leerNumero(this.pasaje()) ?? 0, total, pagado: Math.min(total, this.pagado()), metodo: this.metodo() },
          lineas.map((l) => ({
            producto_id: l.p.id, descripcion: null, kilos: leerNumero(l.kg),
            precio_kg: l.modo === 'kilo' ? leerNumero(l.precio) : null, monto: Math.round(this.totalLinea(l) * 100) / 100,
          })),
          this.descs().filter((d) => (leerNumero(d.m) ?? 0) > 0).map((d) => ({ texto: d.c.trim() || 'descuento', monto: leerNumero(d.m)! })),
        );
      }
      this.anteriorManual.set('');
      await this.router.navigate(['/mercado/cuentas'], { queryParams: { cliente: c.id } });
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
