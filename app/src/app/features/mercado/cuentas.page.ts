import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { TicketManoComponent, agrupar } from '../../shared/components/ticket-mano.component';
import { ddmm, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { ClienteM, Compra, MercadoService, PagoCliente, PagoProveedor, ProveedorM, Saldo, Venta } from './mercado.service';
import { armarTicket } from './tickets';

type Tipo = 'dia' | 'semana' | 'prov';

interface Item {
  clave: string; nombre: string; color: string | null; sub: string; monto: number;
  ticket: ReturnType<typeof armarTicket>; numero: string; fecha: string;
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
  private readonly api = inject(MercadoService);
  private readonly route = inject(ActivatedRoute);
  private readonly ticketCmp = viewChild(TicketManoComponent);

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly tipo = signal<Tipo>('dia');
  readonly sel = signal<Record<Tipo, string | null>>({ dia: null, semana: null, prov: null });
  readonly clientes = signal<ClienteM[]>([]);
  readonly ventasSemana = signal<Venta[]>([]);
  readonly pagosSemana = signal<PagoCliente[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly proveedores = signal<ProveedorM[]>([]);
  readonly compras = signal<Compra[]>([]);
  readonly pagosProv = signal<PagoProveedor[]>([]);
  readonly pagando = signal(false);
  readonly pagoMonto = signal('');
  readonly pagoMetodo = signal<'yape' | 'efectivo'>('efectivo');
  readonly error = signal<string | null>(null);
  readonly ok = signal<string | null>(null);
  readonly soles = soles;

  private cli = (id: number | null) => this.clientes().find((c) => c.id === id);
  private hora = (v: Venta) => new Date(v.created_at).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });

  readonly items = computed<Item[]>(() => {
    const t = this.tipo();
    if (t === 'dia') {
      const deHoy = this.ventasSemana().filter((v) => v.fecha === this.hoy && v.tipo === 'mayor');
      return deHoy.map((v, i): Item => {
        const c = this.cli(v.cliente_id);
        const pagos = this.pagosSemana().filter((p) => p.venta_id === v.id);
        const pagosT = [...(v.pagado > 0 ? [{ txt: 'pagó', monto: v.pagado }] : []), ...pagos.map((p) => ({ txt: 'pagó ' + ddmm(p.fecha), monto: p.monto }))];
        const metodo = v.metodo === 'yape' ? 'con Yape' : v.metodo === 'efectivo' ? 'en efectivo' : '';
        const numero = `VENTA #${String(i + 1).padStart(3, '0')} · ${this.hora(v)}`;
        return {
          clave: 'v' + v.id, nombre: c?.nombre ?? 'Cliente', color: c?.color ?? null, numero, fecha: `${ddmm(v.fecha)}/${v.fecha.slice(0, 4)}`,
          sub: numero, monto: v.total, ticket: armarTicket([v], { pagos: pagosT, metodo }),
          pagar: { tipo: 'cliente' as const, clienteId: v.cliente_id!, ventaId: v.id },
        };
      }).reverse();
    }
    if (t === 'semana') {
      return this.clientes().filter((c) => c.paga === 'semana').map((c): Item | null => {
        const vs = this.ventasSemana().filter((v) => v.cliente_id === c.id && v.tipo === 'mayor');
        const anterior = this.saldos().filter((s) => s.cliente_id === c.id && s.fecha < this.lunes).reduce((a, s) => a + s.debe, 0);
        if (!vs.length && anterior <= 0) return null;
        const pagos = [
          ...vs.filter((v) => v.pagado > 0).map((v) => ({ txt: 'pagó ' + ddmm(v.fecha), monto: v.pagado })),
          ...this.pagosSemana().filter((p) => p.cliente_id === c.id).map((p) => ({ txt: 'pagó ' + ddmm(p.fecha), monto: p.monto })),
        ];
        const tk = armarTicket(vs, { anterior, pagos });
        return {
          clave: 'c' + c.id, nombre: c.nombre, color: c.color, numero: 'CUENTA SEMANAL', fecha: `${ddmm(this.lunes)} al ${ddmm(sumarDias(this.lunes, 5))}`,
          sub: `${vs.length} venta${vs.length === 1 ? '' : 's'}${anterior > 0 ? ' + anterior' : ''}`, monto: tk.debe, ticket: tk,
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
      const ticket = { grupos: agrupar(lineas), totales, total, debe,
        estado: debe > 0.004 ? { txt: 'Le debes', sub: '', monto: debe } : { txt: 'Pagado', sub: '', monto: 0 } };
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

  async ngOnInit(): Promise<void> {
    await this.cargar();
    const c = Number(this.route.snapshot.queryParamMap.get('cliente'));
    if (c) {
      const semanal = this.cli(c)?.paga === 'semana';
      this.tipo.set(semanal ? 'semana' : 'dia');
      const item = this.items().find((i) => i.pagar.tipo === 'cliente' && i.pagar.clienteId === c);
      if (item) this.elegir(item);
    }
  }

  cambiarTipo(t: Tipo): void { this.tipo.set(t); this.pagando.set(false); }
  elegir(i: Item): void { this.sel.set({ ...this.sel(), [this.tipo()]: i.clave }); this.pagando.set(false); }
  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  abrirPago(): void {
    const a = this.actual();
    this.pagoMonto.set(a ? a.ticket.debe.toFixed(2) : '');
    this.pagando.set(!this.pagando());
  }

  async pagar(): Promise<void> {
    const a = this.actual();
    const monto = leerNumero(this.pagoMonto());
    if (!a || !monto || monto <= 0) return this.error.set('Escribe cuánto pagó.');
    this.error.set(null);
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
      this.ok.set(`Pago de ${soles(monto)} registrado.`);
      await this.cargar();
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo registrar.'); }
  }

  async imagen(): Promise<void> {
    const el = this.ticketCmp()?.el.nativeElement as HTMLElement | undefined;
    if (el) await guardarComoImagen(el, `cuenta-${this.actual()?.nombre ?? ''}-${this.hoy}`).catch(() => this.error.set('No se pudo crear la imagen.'));
  }

  private async cargar(): Promise<void> {
    try {
      const domingo = sumarDias(this.lunes, 6);
      const [c, v, pc, s, p, co, pp] = await Promise.all([
        this.api.clientes(), this.api.ventas(this.lunes, domingo, { origen: 'mercado' }), this.api.pagosClientes(this.lunes, domingo),
        this.api.saldos(), this.api.proveedores(), this.api.compras(null, domingo), this.api.pagosProveedores(null, domingo),
      ]);
      this.clientes.set(c); this.ventasSemana.set(v); this.pagosSemana.set(pc); this.saldos.set(s.filter((x) => x.origen === 'mercado'));
      this.proveedores.set(p); this.compras.set(co); this.pagosProv.set(pp);
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
