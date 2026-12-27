import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { OpcionCliente, SelectorClienteComponent } from '../../shared/components/selector-cliente.component';
import { TicketManoComponent } from '../../shared/components/ticket-mano.component';
import { ddmm, diaCorto, finMes, hoyISO, inicioMes, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { ClienteM, MercadoService, PagoCliente, Saldo, Venta } from '../mercado/mercado.service';
import { armarTicket, preguntaEliminar } from '../mercado/tickets';
import { CamalService, Producto } from './camal.service';
import { CuentaCamalComponent } from './cuenta-camal.component';
import { DineroCamalComponent } from './dinero-camal.component';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

interface Linea { producto_id: number | null; nombre: string; descripcion: string | null; soles: string }

interface PreviewTicket {
  nombre: string;
  color: string | null;
  fecha: string;
  numero: string;
  nota?: string;
  ticket: ReturnType<typeof armarTicket>;
}

@Component({
  selector: 'app-camal-ventas',
  imports: [FormsModule, AvatarComponent, SelectorClienteComponent, TicketManoComponent, CuentaCamalComponent, DineroCamalComponent],
  templateUrl: './ventas.page.html',
  styleUrls: ['../mercado/mercado.scss', './ventas.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class VentasPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly camal = inject(CamalService);
  private readonly mercado = inject(MercadoService);
  private readonly ticketCmp = viewChild<TicketManoComponent>('ticketNuevo');
  private readonly ticketPrevCmp = viewChild<TicketManoComponent>('ticketPrev');

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly clientesTodos = signal<ClienteM[]>([]);
  readonly clientes = computed(() => this.clientesTodos().filter((x) => x.activo));
  readonly productos = signal<Producto[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly pagosVentas = signal<PagoCliente[]>([]);

  /** Sube en cada recarga para que los cobros se vuelvan a consultar. */
  readonly version = signal(0);

  readonly cli = signal<number | null>(null);
  readonly fecha = signal(this.hoy);
  readonly editandoId = signal<number | null>(null);
  readonly lineas = signal<Linea[]>([]);
  readonly pasaje = signal('0.00');
  readonly anteriorManual = signal('');
  readonly descs = signal<{ c: string; m: string }[]>([]);
  readonly incluirAnterior = signal(true);
  readonly nuevoCli = signal(false);
  readonly preview = signal<PreviewTicket | null>(null);
  readonly enviando = signal(false);
  nombreNuevo = '';

  // Filtros del historial
  readonly rangoModo = signal<'semana' | 'mes' | 'todo' | 'custom'>('semana');
  readonly filtroDesde = signal(this.lunes);
  readonly filtroHasta = signal(sumarDias(this.lunes, 6));
  readonly filtroCli = signal<number | null>(null);

  readonly soles = soles;
  readonly plano = plano;
  readonly diaCorto = diaCorto;
  readonly ddmm = ddmm;
  readonly sumarDias = sumarDias;

  readonly cliente = computed(() => this.clientesTodos().find((c) => c.id === this.cli()) ?? null);
  readonly numero = computed(() => this.ventas().filter((v) => v.fecha === this.fecha()).length + 1);
  readonly totalLinea = (l: Linea) => leerNumero(l.soles) ?? 0;
  readonly anteriorManualNum = computed(() => Math.max(0, leerNumero(this.anteriorManual()) ?? 0));
  readonly total = computed(() =>
    this.lineas().reduce((a, l) => a + this.totalLinea(l), 0)
    + (leerNumero(this.pasaje()) ?? 0)
    - this.descs().reduce((a, d) => a + (leerNumero(d.m) ?? 0), 0),
  );

  // Deudas activas SOLO del camal (no reemplazadas).
  readonly saldosCamalCliente = computed(() => {
    const id = this.cli();
    if (!id) return [];
    const editId = this.editandoId();
    return this.saldos()
      .filter((s) =>
        s.cliente_id === id
        && s.origen === 'camal'
        && !s.reemplazada_por
        && s.venta_id !== editId
        && s.debe > 0.004,
      )
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.venta_id - b.venta_id);
  });
  readonly anteriorCamalCliente = computed(() => this.saldosCamalCliente().reduce((a, s) => a + s.debe, 0));

  readonly puedeEnviar = computed(() =>
    this.lineas().some((l) => this.totalLinea(l) > 0)
    || this.anteriorManualNum() > 0.004
    || (!this.editandoId() && this.incluirAnterior() && this.anteriorCamalCliente() > 0.004),
  );

  readonly ticket = computed(() => {
    const autoAnt = !this.editandoId() && this.incluirAnterior() ? this.anteriorCamalCliente() : 0;
    const anterior = autoAnt + this.anteriorManualNum();
    return armarTicket([{
      pasaje: leerNumero(this.pasaje()) ?? 0,
      venta_lineas: this.lineas().map((l) => ({
        producto_id: l.producto_id,
        descripcion: l.nombre,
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
    const domingo = sumarDias(this.lunes, 6);
    const semana = this.ventas().filter((x) => x.fecha >= this.lunes && x.fecha <= domingo);
    const vendido = semana.reduce((a, x) => a + x.total, 0);
    const cobrado = semana.filter((x) => x.cobrado).reduce((a, x) => a + x.total, 0);
    const esperando = this.ventas().filter((x) => !x.cobrado && !x.reemplazada_por && this.debeVenta(x.id, 0) > 0.004);
    return {
      vendido,
      esperando: esperando.reduce((a, x) => a + this.debeVenta(x.id, 0), 0),
      nEsperando: esperando.length,
      cobrado,
    };
  });

  readonly ventasFiltradas = computed(() => {
    const d = this.filtroDesde();
    const h = this.filtroHasta();
    const fc = this.filtroCli();
    return this.ventas().filter((v) =>
      (!d || v.fecha >= d)
      && (!h || v.fecha <= h)
      && (!fc || v.cliente_id === fc),
    );
  });

  totalTicket(v: Venta): number {
    return v.total + (v.anterior ?? 0);
  }
  readonly opciones = computed<OpcionCliente[]>(() => this.clientes().map((c) => {
    const debe = this.debeCamalCliente(c.id);
    return { id: c.id, nombre: c.nombre, color: c.color, detalle: (c.paga === 'semana' ? 'cuenta semanal' : 'paga al día') + (debe > 0.004 ? ' · debe ' + soles(debe) : '') };
  }));

  elegirPorId(id: number): void {
    const c = this.clientes().find((x) => x.id === id);
    if (c) this.elegir(c);
  }

  private debeCamalCliente(id: number): number {
    return this.saldos()
      .filter((s) => s.cliente_id === id && s.origen === 'camal' && !s.reemplazada_por)
      .reduce((a, s) => a + s.debe, 0);
  }
  debeVenta(id: number, fallback = 0): number {
    const s = this.saldos().find((x) => x.venta_id === id);
    return s ? s.debe : fallback;
  }
  nombreCli(id: number | null): string {
    return this.clientesTodos().find((c) => c.id === id)?.nombre ?? 'Cliente';
  }
  colorCli(id: number | null): string | null {
    return this.clientesTodos().find((c) => c.id === id)?.color ?? null;
  }
  estadoTxt(v: Venta): string {
    if (v.reemplazada_por) return `Pasada al #${v.reemplazada_por}`;
    if (v.cobrado) return '✓ Cobrado';
    if (this.hoy > sumarDias(v.fecha, 1)) return 'Plazo vencido';
    return 'Esperando check';
  }

  private readonly borrador = borrador('camal.ventas', {
    cli: this.cli,
    fecha: this.fecha,
    lineas: this.lineas,
    pasaje: this.pasaje,
    anteriorManual: this.anteriorManual,
    descs: this.descs,
    incluirAnterior: this.incluirAnterior,
  }, () => !this.editandoId());

  async ngOnInit(): Promise<void> {
    try {
      const [c, p] = await Promise.all([this.mercado.clientes(), this.camal.productos()]);
      this.clientesTodos.set(c);
      this.productos.set(p);
      const activos = c.filter((x) => x.activo);
      if (activos.length) this.elegir(activos[0]);
      this.borrador.restaurar();
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    }
  }

  elegir(c: ClienteM): void {
    this.cli.set(c.id);
    if (!this.editandoId()) {
      this.pasaje.set(c.pasaje ? c.pasaje.toFixed(2) : '0.00');
    }
  }

  agregar(p: Producto): void {
    this.lineas.set([...this.lineas(), { producto_id: p.id, nombre: p.nombre, descripcion: null, soles: '' }]);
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

  ponerRango(modo: 'semana' | 'mes' | 'todo'): void {
    this.rangoModo.set(modo);
    if (modo === 'semana') {
      this.filtroDesde.set(this.lunes);
      this.filtroHasta.set(sumarDias(this.lunes, 6));
    } else if (modo === 'mes') {
      this.filtroDesde.set(inicioMes(this.hoy));
      this.filtroHasta.set(finMes(this.hoy));
    } else {
      this.filtroDesde.set('');
      this.filtroHasta.set('');
    }
    void this.cargarVentas();
  }

  cambiarFiltroDesde(v: string): void {
    this.rangoModo.set('custom');
    this.filtroDesde.set(v);
    void this.cargarVentas();
  }

  cambiarFiltroHasta(v: string): void {
    this.rangoModo.set('custom');
    this.filtroHasta.set(v);
    void this.cargarVentas();
  }

  async crearCliente(): Promise<void> {
    const n = this.nombreNuevo.trim();
    if (!n) return;
    try {
      await this.camal.crearCliente(n);
      const lista = await this.mercado.clientes();
      this.clientesTodos.set(lista);
      const nuevo = lista.find((x) => x.nombre === n);
      if (nuevo) this.elegir(nuevo);
      this.nombreNuevo = '';
      this.nuevoCli.set(false);
    } catch (e) {
      this.mostrar(e);
    }
  }

  editarTicket(v: Venta): void {
    this.editandoId.set(v.id);
    this.cli.set(v.cliente_id);
    this.fecha.set(v.fecha);
    this.pasaje.set(v.pasaje ? v.pasaje.toFixed(2) : '0.00');
    this.anteriorManual.set((v.anterior ?? 0) > 0 ? (v.anterior ?? 0).toFixed(2) : '');
    this.lineas.set(
      v.venta_lineas.map((l) => ({
        producto_id: l.producto_id,
        nombre: l.productos?.nombre ?? l.descripcion ?? 'Producto',
        descripcion: l.descripcion,
        soles: l.monto ? l.monto.toFixed(2) : '',
      })),
    );
    this.descs.set(v.venta_descuentos.map((d) => ({ c: d.texto, m: d.monto.toFixed(2) })));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** Ticket en edición que ya se sumó a otro más nuevo. */
  readonly sumadoEn = computed(() => this.ventas().find((v) => v.id === this.editandoId())?.reemplazada_por ?? null);

  async eliminar(v: Venta): Promise<void> {
    const pagado = v.pagado + this.pagosVentas().filter((p) => p.venta_id === v.id).reduce((a, p) => a + p.monto, 0);
    if (!confirm(preguntaEliminar(v.id, this.totalTicket(v), pagado))) return;
    try {
      await this.mercado.borrarVenta(v.id);
      if (this.editandoId() === v.id) this.cancelarEdicion();
      this.avisos.ok(`Ticket #${v.id} eliminado.`);
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    }
  }

  cancelarEdicion(): void {
    this.editandoId.set(null);
    this.fecha.set(this.hoy);
    this.lineas.set([]);
    this.descs.set([]);
    this.anteriorManual.set('');
    const c = this.cliente();
    this.pasaje.set(c?.pasaje ? c.pasaje.toFixed(2) : '0.00');
  }

  async imagen(): Promise<void> {
    const el = this.ticketCmp()?.el.nativeElement as HTMLElement | undefined;
    if (el) {
      await guardarComoImagen(el, `camal-venta-${this.cliente()?.nombre ?? ''}-${this.fecha()}`)
        .catch(() => this.avisos.error('No se pudo crear la imagen.'));
    }
  }

  verTicket(v: Venta): void {
    const pagos = [
      ...(v.pagado > 0 ? [{ txt: 'pagó', monto: v.pagado }] : []),
      ...this.pagosVentas().filter((p) => p.venta_id === v.id).map((p) => ({
        txt: `pagó ${ddmm(p.fecha)} (${p.metodo === 'efectivo' ? 'efec.' : 'Yape'})`,
        monto: p.monto,
      })),
    ];
    const nota = v.reemplazada_por
      ? `Esta cuenta pasó como saldo anterior al ticket #${v.reemplazada_por}. Ya no se cobra por separado.`
      : undefined;
    this.preview.set({
      nombre: this.nombreCli(v.cliente_id),
      color: this.colorCli(v.cliente_id),
      fecha: `${ddmm(v.fecha)}/${v.fecha.slice(0, 4)}`,
      numero: `CAMAL · VENTA #${String(v.id).padStart(3, '0')}`,
      nota,
      ticket: armarTicket([v], { anterior: v.anterior ?? 0, pagos, metodo: 'pagado' }),
    });
  }

  async imagenPreview(): Promise<void> {
    const el = this.ticketPrevCmp()?.el.nativeElement as HTMLElement | undefined;
    const pv = this.preview();
    if (el && pv) {
      await guardarComoImagen(el, `camal-${pv.nombre}-${pv.fecha.replace(/\//g, '-')}`)
        .catch(() => this.avisos.error('No se pudo crear la imagen.'));
    }
  }

  async enviar(): Promise<void> {
    const c = this.cliente();
    if (!c) return this.avisos.error('Elige el cliente.');
    const lineas = this.lineas()
      .filter((l) => this.totalLinea(l) > 0)
      .map((l) => ({
        producto_id: l.producto_id,
        descripcion: l.producto_id ? null : l.descripcion || l.nombre,
        kilos: null,
        precio_kg: null,
        monto: Math.round(this.totalLinea(l) * 100) / 100,
      }));
    const pasaje = leerNumero(this.pasaje()) ?? 0;
    const descuentos = this.descs()
      .filter((d) => (leerNumero(d.m) ?? 0) > 0)
      .map((d) => ({ texto: d.c.trim() || 'descuento', monto: leerNumero(d.m)! }));
    const totalHoy = Math.max(0, this.total());
    const editId = this.editandoId();

    const antManual = this.anteriorManualNum();
    const previas = !editId && this.incluirAnterior() ? this.saldosCamalCliente() : [];
    const antAuto = previas.reduce((a, s) => a + s.debe, 0);
    const anterior = Math.round((antAuto + antManual) * 100) / 100;

    if (!lineas.length && anterior <= 0.004) {
      return this.avisos.error('Agrega lo que lleva o el saldo anterior.');
    }

    this.enviando.set(true);
    try {
      if (editId) {
        await this.mercado.editarVenta(editId, { cliente_id: c.id, fecha: this.fecha(), pasaje, anterior }, lineas, descuentos);
        this.avisos.ok(`Ticket #${editId} de ${c.nombre} actualizado.`);
        this.editandoId.set(null);
      } else {
        const reemplazarIds = previas.map((s) => s.venta_id);
        await this.camal.crearVentaCamal(this.fecha(), c.id, lineas, {
          pasaje,
          anterior,
          total: totalHoy,
          descuentos,
          reemplazarIds,
        });
        this.avisos.ok(
          reemplazarIds.length
            ? `Ticket de ${c.nombre} enviado (${soles(totalHoy + anterior)}) con ${reemplazarIds.length} cuenta${reemplazarIds.length === 1 ? '' : 's'} anterior${reemplazarIds.length === 1 ? '' : 'es'} sumada${reemplazarIds.length === 1 ? '' : 's'}.`
            : `Cuenta de ${c.nombre} (${soles(totalHoy + anterior)}) enviada a Especial.`,
        );
      }
      this.lineas.set([]);
      this.descs.set([]);
      this.anteriorManual.set('');
      this.fecha.set(this.hoy);
      this.pasaje.set(c.pasaje ? c.pasaje.toFixed(2) : '0.00');
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    } finally {
      this.enviando.set(false);
    }
  }

  /** Después de anotar o borrar un pago. */
  async recargar(): Promise<void> {
    try {
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    }
  }

  private async cargarVentas(): Promise<void> {
    const d = this.filtroDesde();
    const h = this.filtroHasta();
    const domingo = sumarDias(this.lunes, 6);
    const cargarDesde = !d ? null : d < this.lunes ? d : this.lunes;
    const cargarHasta = !h ? null : h > domingo ? h : domingo;

    const [vs, saldos] = await Promise.all([
      this.mercado.ventas(cargarDesde, cargarHasta, { origen: 'camal' }),
      this.mercado.saldos(),
    ]);
    const ordenadas = [...vs].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
    this.ventas.set(ordenadas);
    this.saldos.set(saldos);
    this.pagosVentas.set(await this.mercado.pagosDeVentas(ordenadas.map((v) => v.id)));
    this.version.update((n) => n + 1);
  }

  private mostrar(e: unknown): void {
    this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.');
  }
}
