import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { TicketManoComponent } from '../../shared/components/ticket-mano.component';
import { ddmm, diaCorto, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { ClienteM, MercadoService, PagoCliente, Saldo, Venta } from '../mercado/mercado.service';
import { armarTicket } from '../mercado/tickets';
import { CamalService, Producto } from './camal.service';

interface Linea { p: Producto; soles: string }

interface PreviewTicket {
  nombre: string;
  color: string | null;
  fecha: string;
  numero: string;
  ticket: ReturnType<typeof armarTicket>;
}

@Component({
  selector: 'app-camal-ventas',
  imports: [FormsModule, AvatarComponent, TicketManoComponent],
  templateUrl: './ventas.page.html',
  styleUrls: ['../mercado/mercado.scss', './ventas.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class VentasPage implements OnInit {
  private readonly camal = inject(CamalService);
  private readonly mercado = inject(MercadoService);
  private readonly ticketCmp = viewChild<TicketManoComponent>('ticketNuevo');
  private readonly ticketPrevCmp = viewChild<TicketManoComponent>('ticketPrev');

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly clientes = signal<ClienteM[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly pagosVentas = signal<PagoCliente[]>([]);
  readonly cli = signal<number | null>(null);
  readonly lineas = signal<Linea[]>([]);
  readonly pasaje = signal('0.00');
  readonly anteriorManual = signal('');
  readonly guardarAnterior = signal(true);
  readonly descs = signal<{ c: string; m: string }[]>([]);
  readonly incluirAnterior = signal(true);
  readonly nuevoCli = signal(false);
  readonly preview = signal<PreviewTicket | null>(null);
  readonly error = signal<string | null>(null);
  readonly listo = signal<string | null>(null);
  readonly enviando = signal(false);
  nombreNuevo = '';

  readonly soles = soles;
  readonly plano = plano;
  readonly diaCorto = diaCorto;
  readonly ddmm = ddmm;

  readonly cliente = computed(() => this.clientes().find((c) => c.id === this.cli()) ?? null);
  readonly numero = computed(() => this.ventas().filter((v) => v.fecha === this.hoy).length + 1);
  readonly totalLinea = (l: Linea) => leerNumero(l.soles) ?? 0;
  readonly anteriorManualNum = computed(() => Math.max(0, leerNumero(this.anteriorManual()) ?? 0));
  readonly total = computed(() =>
    this.lineas().reduce((a, l) => a + this.totalLinea(l), 0)
    + (leerNumero(this.pasaje()) ?? 0)
    - this.descs().reduce((a, d) => a + (leerNumero(d.m) ?? 0), 0),
  );
  readonly puedeEnviar = computed(() =>
    this.lineas().some((l) => this.totalLinea(l) > 0)
    || (this.guardarAnterior() && this.anteriorManualNum() > 0.004),
  );

  readonly saldosCliente = computed(() => {
    const id = this.cli();
    if (!id) return [];
    return this.saldos()
      .filter((s) => s.cliente_id === id && s.debe > 0.004)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  });
  readonly anteriorCliente = computed(() => this.saldosCliente().reduce((a, s) => a + s.debe, 0));

  readonly ticket = computed(() => {
    const anterior = (this.incluirAnterior() ? this.anteriorCliente() : 0) + this.anteriorManualNum();
    return armarTicket([{
      pasaje: leerNumero(this.pasaje()) ?? 0,
      venta_lineas: this.lineas().map((l) => ({
        producto_id: l.p.id,
        descripcion: l.p.nombre,
        kilos: null,
        precio_kg: null,
        monto: this.totalLinea(l),
      })),
      venta_descuentos: this.descs()
        .filter((d) => (leerNumero(d.m) ?? 0) > 0)
        .map((d) => ({ texto: d.c, monto: leerNumero(d.m)! })),
    }], { anterior });
  });

  readonly kpis = computed(() => {
    const v = this.ventas();
    const vendido = v.reduce((a, x) => a + x.total, 0);
    const cobrado = v.filter((x) => x.cobrado).reduce((a, x) => a + x.total, 0);
    const esperando = v.filter((x) => !x.cobrado);
    return {
      vendido,
      esperando: esperando.reduce((a, x) => a + this.debeVenta(x.id, x.total), 0),
      nEsperando: esperando.length,
      cobrado,
    };
  });

  debeCliente(id: number): number {
    return this.saldos().filter((s) => s.cliente_id === id).reduce((a, s) => a + s.debe, 0);
  }
  debeVenta(id: number, fallback = 0): number {
    const s = this.saldos().find((x) => x.venta_id === id);
    return s ? s.debe : fallback;
  }
  nombreCli(id: number | null): string {
    return this.clientes().find((c) => c.id === id)?.nombre ?? 'Cliente';
  }
  colorCli(id: number | null): string | null {
    return this.clientes().find((c) => c.id === id)?.color ?? null;
  }

  async ngOnInit(): Promise<void> {
    try {
      const [c, p] = await Promise.all([this.mercado.clientes(), this.camal.productos()]);
      const activos = c.filter((x) => x.activo);
      this.clientes.set(activos);
      this.productos.set(p);
      if (activos.length) this.elegir(activos[0]);
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    }
  }

  elegir(c: ClienteM): void {
    this.cli.set(c.id);
    this.pasaje.set(c.pasaje ? c.pasaje.toFixed(2) : '0.00');
  }

  agregar(p: Producto): void {
    this.lineas.set([...this.lineas(), { p, soles: '' }]);
  }

  cambiar(i: number, e: Event): void {
    const soles = this.val(e);
    this.lineas.set(this.lineas().map((l, j) => (j === i ? { ...l, soles } : l)));
  }

  quitar(i: number): void {
    this.lineas.set(this.lineas().filter((_, j) => j !== i));
  }

  agregarDesc(): void {
    this.descs.set([...this.descs(), { c: '', m: '' }]);
  }

  cambiarDesc(i: number, patch: Partial<{ c: string; m: string }>): void {
    this.descs.set(this.descs().map((d, j) => (j === i ? { ...d, ...patch } : d)));
  }

  quitarDesc(i: number): void {
    this.descs.set(this.descs().filter((_, j) => j !== i));
  }

  val(e: Event): string {
    return (e.target as HTMLInputElement).value;
  }

  async crearCliente(): Promise<void> {
    const n = this.nombreNuevo.trim();
    if (!n) return;
    try {
      await this.camal.crearCliente(n);
      const lista = (await this.mercado.clientes()).filter((x) => x.activo);
      this.clientes.set(lista);
      const nuevo = lista.find((x) => x.nombre === n);
      if (nuevo) this.elegir(nuevo);
      this.nombreNuevo = '';
      this.nuevoCli.set(false);
    } catch (e) {
      this.mostrar(e);
    }
  }

  async imagen(): Promise<void> {
    const el = this.ticketCmp()?.el.nativeElement as HTMLElement | undefined;
    if (el) {
      await guardarComoImagen(el, `camal-venta-${this.cliente()?.nombre ?? ''}-${this.hoy}`)
        .catch(() => this.error.set('No se pudo crear la imagen.'));
    }
  }

  verTicket(v: Venta): void {
    const pagos = [
      ...(v.pagado > 0 ? [{ txt: 'pagó', monto: v.pagado }] : []),
      ...this.pagosVentas().filter((p) => p.venta_id === v.id).map((p) => ({ txt: 'pagó ' + ddmm(p.fecha), monto: p.monto })),
    ];
    this.preview.set({
      nombre: this.nombreCli(v.cliente_id),
      color: this.colorCli(v.cliente_id),
      fecha: `${ddmm(v.fecha)}/${v.fecha.slice(0, 4)}`,
      numero: `CAMAL · VENTA #${String(v.id).padStart(3, '0')}`,
      ticket: armarTicket([v], { pagos, metodo: 'con Yape' }),
    });
  }

  async imagenPreview(): Promise<void> {
    const el = this.ticketPrevCmp()?.el.nativeElement as HTMLElement | undefined;
    const pv = this.preview();
    if (el && pv) {
      await guardarComoImagen(el, `camal-${pv.nombre}-${pv.fecha.replace(/\//g, '-')}`)
        .catch(() => this.error.set('No se pudo crear la imagen.'));
    }
  }

  async enviar(): Promise<void> {
    const c = this.cliente();
    if (!c) return this.error.set('Elige el cliente.');
    const lineas = this.lineas()
      .filter((l) => this.totalLinea(l) > 0)
      .map((l) => ({
        producto_id: l.p.id,
        descripcion: null,
        kilos: null,
        precio_kg: null,
        monto: Math.round(this.totalLinea(l) * 100) / 100,
      }));
    const antManual = this.anteriorManualNum();
    const anotarAnterior = this.guardarAnterior() && antManual > 0.004;
    if (!lineas.length && !anotarAnterior) return this.error.set('Agrega lo que lleva o el saldo anterior.');
    const pasaje = leerNumero(this.pasaje()) ?? 0;
    const descuentos = this.descs()
      .filter((d) => (leerNumero(d.m) ?? 0) > 0)
      .map((d) => ({ texto: d.c.trim() || 'descuento', monto: leerNumero(d.m)! }));
    const total = Math.max(0, this.total());

    this.enviando.set(true);
    this.error.set(null);
    try {
      if (anotarAnterior) {
        const montoAnt = Math.round(antManual * 100) / 100;
        await this.camal.crearVentaCamal(
          sumarDias(this.hoy, -1),
          c.id,
          [{ producto_id: null, descripcion: 'Saldo anterior', kilos: null, precio_kg: null, monto: montoAnt }],
          { pasaje: 0, total: montoAnt },
        );
      }
      if (lineas.length) {
        await this.camal.crearVentaCamal(this.hoy, c.id, lineas, { pasaje, total, descuentos });
      }
      this.listo.set(
        lineas.length && anotarAnterior
          ? `Cuenta y saldo anterior (${soles(antManual)}) de ${c.nombre} enviados a Especial.`
          : anotarAnterior
            ? `Saldo anterior (${soles(antManual)}) guardado para ${c.nombre}.`
            : `Cuenta de ${c.nombre} enviada a Especial y asociada en Mercado.`,
      );
      this.lineas.set([]);
      this.descs.set([]);
      this.anteriorManual.set('');
      this.pasaje.set(c.pasaje ? c.pasaje.toFixed(2) : '0.00');
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    } finally {
      this.enviando.set(false);
    }
  }

  private async cargarVentas(): Promise<void> {
    const domingo = sumarDias(this.lunes, 6);
    const [vs, saldos] = await Promise.all([
      this.mercado.ventas(this.lunes, domingo, { origen: 'camal' }),
      this.mercado.saldos(),
    ]);
    const ordenadas = [...vs].reverse();
    this.ventas.set(ordenadas);
    this.saldos.set(saldos);
    this.pagosVentas.set(await this.mercado.pagosDeVentas(ordenadas.map((v) => v.id)));
  }

  private mostrar(e: unknown): void {
    this.error.set(e instanceof Error ? e.message : 'Algo salió mal.');
  }
}
