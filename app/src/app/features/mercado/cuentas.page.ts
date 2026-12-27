import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { TicketManoComponent, agrupar } from '../../shared/components/ticket-mano.component';
import { ddmm, diaCorto, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { ClienteM, Compra, MercadoService, PagoCliente, PagoProveedor, ProveedorM, Saldo, Venta, YapePendiente } from './mercado.service';
import { armarTicket, armarTicketSemanal, preguntaEliminar } from './tickets';
import { AuthService } from '../../core/auth.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

type Tipo = 'dia' | 'semana' | 'prov';

interface Item {
  clave: string;
  nombre: string;
  color: string | null;
  etiqueta?: string;
  sub: string;
  monto: number;
  ticket: ReturnType<typeof armarTicket>;
  numero: string;
  fecha: string;
  pagable?: boolean;
  porConfirmar?: number;
  venta?: Venta;
  pagar: { tipo: 'cliente'; clienteId: number; ventaId: number | null } | { tipo: 'prov'; proveedorId: number };
}

@Component({
  selector: 'app-mercado-cuentas',
  imports: [AvatarComponent, TicketManoComponent],
  templateUrl: './cuentas.page.html',
  styleUrl: './mercado.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class CuentasPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly auth = inject(AuthService);
  private readonly api = inject(MercadoService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly ticketCmp = viewChild(TicketManoComponent);

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  /** Día que se está mirando en "Venta del día". */
  readonly dia = signal(this.hoy);
  readonly tipo = signal<Tipo>('dia');
  readonly sel = signal<Record<Tipo, string | null>>({ dia: null, semana: null, prov: null });
  readonly filtroCliente = signal<number | null>(null);
  readonly clientes = signal<ClienteM[]>([]);
  readonly ventasSemana = signal<Venta[]>([]);
  readonly ventasExtra = signal<Venta[]>([]);
  readonly pagosVentas = signal<PagoCliente[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly yapesPendientes = signal<YapePendiente[]>([]);
  readonly proveedores = signal<ProveedorM[]>([]);
  readonly compras = signal<Compra[]>([]);
  readonly pagosProv = signal<PagoProveedor[]>([]);
  readonly pagando = signal(false);
  readonly pagoMonto = signal('');
  readonly pagoMetodo = signal<'yape' | 'efectivo'>('efectivo');
  readonly soles = soles;

  private cli = (id: number | null) => this.clientes().find((c) => c.id === id);
  nombreCli = (id: number | null) => this.cli(id)?.nombre ?? 'Cliente';
  private hora = (v: Venta) => new Date(v.created_at).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });

  private todasVentas = computed(() => {
    const mapa = new Map<number, Venta>();
    for (const v of this.ventasSemana()) mapa.set(v.id, v);
    for (const v of this.ventasExtra()) mapa.set(v.id, v);
    return [...mapa.values()].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.created_at.localeCompare(b.created_at));
  });

  private porConfirmar(filtro: (y: YapePendiente) => boolean): number {
    return this.yapesPendientes().filter(filtro).reduce((a, y) => a + y.monto, 0);
  }
  private conYape(tk: ReturnType<typeof armarTicket>, pendiente: number): ReturnType<typeof armarTicket> {
    return pendiente > 0 && tk.debe > 0.004 ? { ...tk, estado: { ...tk.estado, sub: '· Yape pendiente' } } : tk;
  }

  readonly vacioTexto = computed(() => {
    const cid = this.filtroCliente();
    if (cid) return `No hay ventas ni deudas pendientes para ${this.nombreCli(cid)}.`;
    return this.tipo() === 'dia'
      ? `No hay ventas por mayor ${this.dia() === this.hoy ? 'hoy' : 'el ' + diaCorto(this.dia())}.`
      : this.tipo() === 'semana'
        ? 'No hay cuentas semanales esta semana.'
        : 'No hay compras esta semana.';
  });

  readonly items = computed<Item[]>(() => {
    const t = this.tipo();
    const fc = this.filtroCliente();

    if (t === 'dia') {
      const idsPendientes = new Set(this.saldos().map((s) => s.venta_id));
      let listaVentas: Venta[];
      if (this.dia() !== this.hoy) {
        listaVentas = this.todasVentas().filter((v) => v.tipo === 'mayor' && v.fecha === this.dia() && (!fc || v.cliente_id === fc));
      } else if (fc) {
        // Al entrar desde "Ver cuenta", muestra todas sus ventas de hoy, las que aún debe (Camal o Mercado)
        // y si no tiene de hoy ni pendientes, sus ventas recientes para que nunca salga vacía.
        const delCli = this.todasVentas().filter((v) => v.cliente_id === fc && v.tipo === 'mayor');
        const hoyOPend = delCli.filter((v) => v.fecha === this.hoy || idsPendientes.has(v.id));
        listaVentas = hoyOPend.length ? hoyOPend : delCli;
      } else {
        listaVentas = this.todasVentas().filter((v) => v.tipo === 'mayor' && (v.fecha === this.hoy || idsPendientes.has(v.id)));
      }

      return listaVentas.map((v): Item => {
        const c = this.cli(v.cliente_id);
        const origenTxt = v.origen === 'camal' ? 'Camal' : 'Mercado';
        const pagos = this.pagosVentas().filter((p) => p.venta_id === v.id);
        const pagosT = [
          ...(v.pagado > 0 ? [{ txt: 'pagó', monto: v.pagado }] : []),
          ...pagos.map((p) => ({ txt: 'pagó ' + ddmm(p.fecha), monto: p.monto })),
        ];
        // En el camal, el "anterior" ya está guardado en v.anterior (no se suma otra vez).
        // En el mercado, se muestra lo que el cliente aún debe de otras ventas anteriores.
        const anterior = v.origen === 'camal'
          ? (v.anterior ?? 0)
          : v.cliente_id
            ? this.saldos()
              .filter((s) => s.cliente_id === v.cliente_id && s.venta_id !== v.id && s.fecha <= v.fecha && (s.fecha < v.fecha || s.venta_id < v.id))
              .reduce((a, s) => a + s.debe, 0)
            : 0;
        const metodo = v.metodo === 'yape' ? 'con Yape' : v.metodo === 'efectivo' ? 'en efectivo' : '';
        const numero = `${origenTxt.toUpperCase()} · #${String(v.id).padStart(3, '0')} · ${this.hora(v)}`;
        const tk = armarTicket([v], { anterior, pagos: pagosT, metodo });
        const saldoVenta = this.saldos().find((s) => s.venta_id === v.id)?.debe ?? 0;
        const pendiente = this.porConfirmar((y) => y.venta_id === v.id);
        const sub = v.reemplazada_por
          ? `${diaCorto(v.fecha)} · pasada al #${v.reemplazada_por}`
          : `${diaCorto(v.fecha)}${saldoVenta > 0.004 ? ' · debe ' + soles(saldoVenta) : ' · pagado'}${pendiente ? ' · Yape por confirmar' : ''}`;
        return {
          clave: 'v' + v.id,
          nombre: c?.nombre ?? 'Cliente',
          color: c?.color ?? null,
          etiqueta: origenTxt,
          numero,
          fecha: `${ddmm(v.fecha)}/${v.fecha.slice(0, 4)}`,
          sub,
          monto: v.total + (v.origen === 'camal' ? (v.anterior ?? 0) : 0),
          ticket: this.conYape(tk, pendiente),
          porConfirmar: pendiente,
          pagable: !v.reemplazada_por,
          venta: v,
          pagar: { tipo: 'cliente' as const, clienteId: v.cliente_id!, ventaId: v.id },
        };
      }).reverse();
    }

    if (t === 'semana') {
      const lista = this.clientes().filter((c) => c.paga === 'semana' && (!fc || c.id === fc));
      return lista.map((c): Item | null => {
        const vs = this.ventasSemana().filter((v) => v.cliente_id === c.id && v.tipo === 'mayor')
          .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.created_at.localeCompare(b.created_at));
        const idsVs = new Set(vs.map((v) => v.id));
        const pagosDe = (v: Venta) => v.pagado + this.pagosVentas().filter((p) => p.venta_id === v.id).reduce((a, p) => a + p.monto, 0);
        const falta = (v: Venta) => Math.max(0, v.total + (v.anterior ?? 0) - pagosDe(v));

        const antSaldos = this.saldos().filter((s) => s.cliente_id === c.id && s.fecha < this.lunes).reduce((a, s) => a + s.debe, 0);
        // El "anterior" del camal puede incluir tickets de esta misma semana, que ya salen con su fecha: no se suman dos veces.
        const antCamal = vs.reduce((a, v) => a + (v.anterior ?? 0), 0)
          - vs.filter((v) => v.reemplazada_por && idsVs.has(v.reemplazada_por)).reduce((a, v) => a + falta(v), 0);
        const anterior = Math.max(0, antSaldos + antCamal);
        if (!vs.length && anterior <= 0) return null;

        const pagos = [
          ...vs.filter((v) => v.pagado > 0).map((v) => ({ txt: 'pagó ' + ddmm(v.fecha), monto: v.pagado })),
          ...this.pagosVentas().filter((p) => p.cliente_id === c.id && p.fecha >= this.lunes && (!p.venta_id || idsVs.has(p.venta_id))).map((p) => ({ txt: 'pagó ' + ddmm(p.fecha), monto: p.monto })),
          ...vs.filter((v) => v.redondeado && falta(v) > 0.004).map((v) => ({ txt: 'saldado', monto: falta(v) })),
        ];
        const tk = armarTicketSemanal(vs, { anterior, pagos });
        const tieneCamal = vs.some((v) => v.origen === 'camal');
        const tieneMercado = vs.some((v) => v.origen === 'mercado');
        const origenSub = tieneCamal && tieneMercado ? 'Mercado + Camal' : tieneCamal ? 'Camal' : tieneMercado ? 'Mercado' : '';
        const pendiente = this.porConfirmar((y) => y.cliente_id === c.id);
        return {
          clave: 'c' + c.id,
          nombre: c.nombre,
          color: c.color,
          etiqueta: origenSub || undefined,
          numero: 'CUENTA SEMANAL',
          fecha: `${ddmm(this.lunes)} al ${ddmm(sumarDias(this.lunes, 5))}`,
          sub: `${vs.length} venta${vs.length === 1 ? '' : 's'}${anterior > 0 ? ' + anterior' : ''}`,
          monto: tk.debe,
          ticket: this.conYape(tk, pendiente),
          porConfirmar: pendiente,
          pagar: { tipo: 'cliente' as const, clienteId: c.id, ventaId: null },
        };
      }).filter((x): x is Item => !!x);
    }

    return this.proveedores().map((p): Item | null => {
      const cs = this.compras().filter((c) => c.proveedor_id === p.id);
      const semana = cs.filter((c) => c.fecha >= this.lunes);
      const antesDeuda = cs.filter((c) => c.fecha < this.lunes).reduce((a, c) => a + c.debe, 0);
      const pagosAntes = this.pagosProv().filter((x) => x.proveedor_id === p.id && x.fecha < this.lunes).reduce((a, x) => a + x.monto, 0);
      const anterior = Math.max(0, antesDeuda - pagosAntes);
      if (!semana.length && anterior <= 0) return null;
      const lineas = semana.flatMap((c) => c.compra_lineas.map((l) => ({ monto: l.monto, txt: l.descripcion, kg: l.kilos ? `${l.kilos} kg` : '' })));
      const desc = semana.filter((c) => c.descuento > 0);
      const pagos = [
        ...semana.filter((c) => c.pagado > 0).map((c) => ({ txt: 'pagué ' + ddmm(c.fecha), monto: c.pagado })),
        ...this.pagosProv().filter((x) => x.proveedor_id === p.id && x.fecha >= this.lunes).map((x) => ({ txt: 'a cuenta', monto: x.monto })),
      ];
      const sub = lineas.reduce((a, l) => a + l.monto, 0);
      const total = sub - desc.reduce((a, c) => a + c.descuento, 0) + anterior;
      const pagado = pagos.reduce((a, x) => a + x.monto, 0);
      const debe = Math.max(0, total - pagado);
      const totales = [
        { txt: '', monto: plano(sub), tipo: 'suma' as const },
        ...desc.map((c) => ({ txt: c.descuento_texto || 'descuento', monto: '−' + plano(c.descuento), tipo: 'desc' as const })),
        ...(anterior > 0 ? [{ txt: 'anterior', monto: plano(anterior) }] : []),
        { txt: '', monto: plano(total), tipo: 'fuerte' as const },
        ...pagos.map((x) => ({ txt: x.txt, monto: '−' + plano(x.monto), tipo: 'desc' as const })),
      ];
      const ticket = {
        grupos: agrupar(lineas), totales, total, debe, bloques: [],
        estado: debe > 0.004 ? { txt: 'Le debes', sub: '', monto: debe } : { txt: 'Pagado', sub: '', monto: 0 },
      };
      return {
        clave: 'p' + p.id, nombre: p.nombre, color: null, numero: 'COMPRAS', fecha: `${ddmm(this.lunes)} al ${ddmm(sumarDias(this.lunes, 5))}`,
        sub: `${semana.length} compra${semana.length === 1 ? '' : 's'}`, monto: debe, ticket,
        pagar: { tipo: 'prov' as const, proveedorId: p.id },
      };
    }).filter((x): x is Item => !!x);
  });

  readonly actual = computed(() => {
    const lista = this.items();
    return lista.find((i) => i.clave === this.sel()[this.tipo()]) ?? lista[0] ?? null;
  });

  private readonly borrador = borrador('mercado.cuentas', {
    tipo: this.tipo,
    sel: this.sel,
    dia: this.dia,
  });

  async ngOnInit(): Promise<void> {
    const c = Number(this.route.snapshot.queryParamMap.get('cliente'));
    // Desde "Ver cuenta" se muestra ese cliente; si no, se vuelve a donde estaba.
    if (!c) this.borrador.restaurar();
    await this.cargar(c || null);
    if (c) {
      this.filtroCliente.set(c);
      const semanal = this.cli(c)?.paga === 'semana';
      this.tipo.set(semanal ? 'semana' : 'dia');
      const item = this.items().find((i) => i.pagar.tipo === 'cliente' && i.pagar.clienteId === c);
      if (item) this.elegir(item);
      else if (semanal) {
        // Si es semanal sin ventas esta semana ni saldo anterior, busca sus tickets en "dia"
        this.tipo.set('dia');
      }
    }
  }

  async verDia(fecha: string): Promise<void> {
    this.dia.set(fecha || this.hoy);
    this.pagando.set(false);
    await this.cargar(this.filtroCliente());
  }

  editar(v: Venta): Promise<boolean> {
    return this.router.navigate(['/mercado/mayor'], { queryParams: { editar: v.id } });
  }

  async eliminar(v: Venta): Promise<void> {
    const pagado = v.pagado + this.pagosVentas().filter((p) => p.venta_id === v.id).reduce((a, p) => a + p.monto, 0);
    if (!confirm(preguntaEliminar(v.id, v.total, pagado))) return;
    try {
      await this.api.borrarVenta(v.id);
      this.pagando.set(false);
      this.avisos.ok(`Ticket #${v.id} eliminado.`);
      await this.cargar(this.filtroCliente());
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo eliminar.'); }
  }

  limpiarFiltro(): void {
    this.filtroCliente.set(null);
    this.pagando.set(false);
  }

  cambiarTipo(t: Tipo): void { this.tipo.set(t); this.pagando.set(false); }
  elegir(i: Item): void { this.sel.set({ ...this.sel(), [this.tipo()]: i.clave }); this.pagando.set(false); }
  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  abrirPago(): void {
    const a = this.actual();
    this.pagoMonto.set(a ? Math.max(0, a.ticket.debe - (a.porConfirmar ?? 0)).toFixed(2) : '');
    this.pagando.set(!this.pagando());
  }

  async pagar(): Promise<void> {
    const a = this.actual();
    const monto = leerNumero(this.pagoMonto());
    if (!a || !monto || monto <= 0) return this.avisos.error('Escribe cuánto pagó.');
    try {
      if (a.pagar.tipo === 'prov') {
        await this.api.pagarProveedor({ proveedor_id: a.pagar.proveedorId, fecha: this.hoy, monto, metodo: this.pagoMetodo() });
      } else {
        // El pago se reparte entre las deudas más antiguas (o primero la venta elegida).
        const deudas = this.saldos().filter((s) => s.cliente_id === (a.pagar as { clienteId: number }).clienteId)
          .sort((x, y) => (x.venta_id === (a.pagar as { ventaId: number | null }).ventaId ? -1 : 0) - (y.venta_id === (a.pagar as { ventaId: number | null }).ventaId ? -1 : 0) || x.fecha.localeCompare(y.fecha));
        let resto = monto;
        for (const d of deudas) {
          if (resto <= 0.004) break;
          const parte = Math.min(resto, d.debe);
          await this.api.registrarPago({ cliente_id: a.pagar.clienteId, venta_id: d.venta_id, fecha: this.hoy, monto: Math.round(parte * 100) / 100, metodo: this.pagoMetodo() });
          resto -= parte;
        }
        if (resto > 0.004) await this.api.registrarPago({ cliente_id: a.pagar.clienteId, venta_id: null, fecha: this.hoy, monto: Math.round(resto * 100) / 100, metodo: this.pagoMetodo() });
      }
      this.pagando.set(false);
      this.avisos.ok(a.pagar.tipo === 'cliente' && this.pagoMetodo() === 'yape'
        ? `Yape de ${soles(monto)} anotado.` + (this.auth.rol() === 'camal' ? '' : ' Se descuenta cuando Especial lo confirme.')
        : `Pago de ${soles(monto)} registrado.`);
      await this.cargar(this.filtroCliente());
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo registrar.'); }
  }

  async imagen(): Promise<void> {
    const el = this.ticketCmp()?.el.nativeElement as HTMLElement | undefined;
    if (el) await guardarComoImagen(el, `cuenta-${this.actual()?.nombre ?? ''}-${this.hoy}`).catch(() => this.avisos.error('No se pudo crear la imagen.'));
  }

  private async cargar(clienteParam: number | null = null): Promise<void> {
    try {
      const domingo = sumarDias(this.lunes, 6);
      const [c, v, pc, s, p, co, pp, yp] = await Promise.all([
        this.api.clientes(),
        this.api.ventas(this.lunes, domingo),
        this.api.pagosClientes(this.lunes, domingo),
        this.api.saldos(),
        this.api.proveedores(),
        this.api.compras(null, domingo),
        this.api.pagosProveedores(null, domingo),
        this.api.yapesPendientes(),
      ]);
      this.yapesPendientes.set(yp);
      // Carga también ventas anteriores que aún tienen saldo pendiente (Camal o Mercado)
      const enSemana = new Set(v.map((x) => x.id));
      const faltan = s.map((x) => x.venta_id).filter((id) => !enSemana.has(id));
      const dia = this.dia();
      const [delDia, extraSaldos, recientesCli] = await Promise.all([
        dia < this.lunes || dia > domingo ? this.api.ventas(dia, dia) : Promise.resolve([] as Venta[]),
        this.api.ventasPorIds(faltan),
        clienteParam ? this.api.ventasRecientesCliente(clienteParam, 15) : Promise.resolve([] as Venta[]),
      ]);
      const extraMap = new Map<number, Venta>();
      for (const x of [...delDia, ...extraSaldos, ...recientesCli]) if (!enSemana.has(x.id)) extraMap.set(x.id, x);
      const extras = [...extraMap.values()];
      const idsTodos = [...v.map((x) => x.id), ...extras.map((x) => x.id)];
      const pagosTodos = await this.api.pagosDeVentas(idsTodos);
      const pagosMap = new Map<number, PagoCliente>();
      for (const x of [...pc, ...pagosTodos]) pagosMap.set(x.id, x);

      this.clientes.set(c);
      this.ventasSemana.set(v);
      this.ventasExtra.set(extras);
      this.pagosVentas.set([...pagosMap.values()]);
      this.saldos.set(s);
      this.proveedores.set(p);
      this.compras.set(co);
      this.pagosProv.set(pp);
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
