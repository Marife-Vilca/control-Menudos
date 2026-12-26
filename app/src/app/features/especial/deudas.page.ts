import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { TicketManoComponent } from '../../shared/components/ticket-mano.component';
import { ddmm, diaCorto, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, soles } from '../../shared/numeros';
import { MAX_REDONDEO } from '../../shared/reglas';
import { ClienteM, MercadoService, PagoCliente, Saldo, Venta, YapePendiente } from '../mercado/mercado.service';
import { armarTicket } from '../mercado/tickets';
import { EspecialService } from './especial.service';

interface TicketDetalle {
  ventaId: number;
  fecha: string;
  numero: string;
  ticket: ReturnType<typeof armarTicket>;
}

@Component({
  selector: 'app-especial-deudas',
  imports: [AvatarComponent, TicketManoComponent],
  templateUrl: './deudas.page.html',
  styleUrls: ['../mercado/mercado.scss', './deudas.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class DeudasPage implements OnInit {
  private readonly api = inject(MercadoService);
  private readonly especial = inject(EspecialService);
  private readonly hoja = viewChild<ElementRef<HTMLElement>>('hoja');

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly clientes = signal<ClienteM[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly yapesPendientes = signal<YapePendiente[]>([]);
  readonly pagos = signal<PagoCliente[]>([]);
  readonly pagosVentas = signal<PagoCliente[]>([]);
  readonly sel = signal<number | null>(null);
  readonly ticketSel = signal<number | null>(null);
  readonly pagando = signal(false);
  readonly monto = signal('');
  readonly metodo = signal<'yape' | 'efectivo'>('efectivo');
  readonly error = signal<string | null>(null);
  readonly ok = signal<string | null>(null);
  readonly soles = soles;

  readonly lista = computed(() => {
    const mapa = new Map<number, Saldo[]>();
    for (const s of this.saldos()) if (s.cliente_id) mapa.set(s.cliente_id, [...(mapa.get(s.cliente_id) ?? []), s]);
    return [...mapa].map(([id, ss]) => ({
      c: this.clientes().find((x) => x.id === id),
      ss: ss.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.venta_id - b.venta_id),
      debe: ss.reduce((a, s) => a + s.debe, 0),
    })).filter((x) => x.c).sort((a, b) => b.debe - a.debe);
  });
  readonly actual = computed(() => this.lista().find((x) => x.c!.id === this.sel()) ?? this.lista()[0] ?? null);
  readonly total = computed(() => this.lista().reduce((a, x) => a + x.debe, 0));
  readonly cobrado = computed(() => this.pagos().reduce((a, p) => a + p.monto, 0));

  vencioCamal(s: Saldo): boolean { return s.origen === 'camal' && this.hoy > sumarDias(s.fecha, 1); }

  readonly pagables = computed(() => {
    const a = this.actual();
    if (!a) return [];
    return a.ss.filter((s) => !this.vencioCamal(s));
  });

  readonly totalPagable = computed(() => this.pagables().reduce((a, s) => a + s.debe, 0));
  readonly yapePendiente = computed(() => {
    const id = this.actual()?.c?.id;
    return this.yapesPendientes().filter((y) => y.cliente_id === id).reduce((a, y) => a + y.monto, 0);
  });
  /** Lo que se perdería si se salda ahora con el monto escrito (0 = no se puede saldar). */
  readonly perdida = computed(() => {
    const pago = this.pagando() ? leerNumero(this.monto()) ?? 0 : 0;
    const falta = Math.round((this.totalPagable() - pago) * 100) / 100;
    return falta > 0 && falta <= MAX_REDONDEO ? falta : 0;
  });

  readonly ticketsVisibles = computed<TicketDetalle[]>(() => {
    const a = this.actual();
    if (!a) return [];
    const filtro = this.ticketSel();
    const ss = filtro ? a.ss.filter((s) => s.venta_id === filtro) : a.ss;
    return ss.map((s): TicketDetalle | null => {
      const v = this.ventas().find((x) => x.id === s.venta_id);
      if (!v) return null;
      const pagos = [
        ...(v.pagado > 0 ? [{ txt: 'pagó', monto: v.pagado }] : []),
        ...this.pagosVentas().filter((p) => p.venta_id === v.id).map((p) => ({ txt: `pagó ${ddmm(p.fecha)} (${p.metodo === 'efectivo' ? 'efec.' : 'Yape'})`, monto: p.monto })),
      ];
      const origenTxt = v.origen === 'camal' ? 'CAMAL' : 'MERCADO';
      const metodo = v.metodo === 'yape' ? 'con Yape' : v.metodo === 'efectivo' ? 'en efectivo' : '';
      return {
        ventaId: v.id,
        fecha: `${ddmm(v.fecha)}/${v.fecha.slice(0, 4)}`,
        numero: `${origenTxt} · VENTA #${String(v.id).padStart(3, '0')}`,
        ticket: armarTicket([v], { anterior: v.anterior ?? 0, pagos, metodo }),
      };
    }).filter((x): x is TicketDetalle => !!x);
  });

  sub(x: { ss: Saldo[] }): string {
    const n = x.ss.length;
    return `${n} día${n === 1 ? '' : 's'} · desde ${diaCorto(x.ss[0].fecha)}`;
  }
  diaCorto = diaCorto;
  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  elegirCliente(id: number): void {
    this.sel.set(id);
    this.ticketSel.set(null);
    this.pagando.set(false);
  }

  alternarTicket(ventaId: number): void {
    this.ticketSel.set(this.ticketSel() === ventaId ? null : ventaId);
  }

  abrirPago(): void {
    const total = this.totalPagable();
    this.monto.set(total > 0 ? total.toFixed(2) : '');
    this.pagando.set(!this.pagando());
  }

  async pagar(): Promise<void> {
    const a = this.actual();
    const ss = this.pagables();
    const m = leerNumero(this.monto());
    if (!a || !ss.length || !m || m <= 0) return this.error.set('Escribe cuánto pagó.');
    this.error.set(null);
    try {
      let resto = m;
      for (const s of ss) {
        if (resto <= 0.004) break;
        const parte = Math.min(resto, s.debe);
        await this.api.registrarPago({ cliente_id: a.c!.id, venta_id: s.venta_id, fecha: this.hoy, monto: Math.round(parte * 100) / 100, metodo: this.metodo() });
        resto -= parte;
      }
      if (resto > 0.004) await this.api.registrarPago({ cliente_id: a.c!.id, venta_id: null, fecha: this.hoy, monto: Math.round(resto * 100) / 100, metodo: this.metodo() });
      this.ok.set(`Pago de ${soles(m)} anotado a ${a.c!.nombre}.`);
      this.pagando.set(false);
      await this.cargar();
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo anotar.'); }
  }

  async saldar(): Promise<void> {
    const a = this.actual();
    const perdida = this.perdida();
    if (!a || !perdida) return;
    const pago = this.pagando() ? leerNumero(this.monto()) ?? 0 : 0;
    const detalle = pago > 0 ? `Se anota el pago de ${soles(pago)} y se` : 'Se';
    if (!confirm(`${detalle} pierden ${soles(perdida)}. ¿Saldar la cuenta de ${a.c!.nombre}?`)) return;
    this.error.set(null);
    try {
      const perdido = await this.especial.saldarCuenta(a.c!.id, pago, this.metodo());
      this.ok.set(`Cuenta de ${a.c!.nombre} saldada. Pérdida: ${soles(perdido)}.`);
      this.pagando.set(false);
      await this.cargar();
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo saldar.'); }
  }

  async imagen(): Promise<void> {
    const el = this.hoja()?.nativeElement;
    if (el) await guardarComoImagen(el, `deuda-${this.actual()?.c?.nombre ?? ''}`).catch(() => this.error.set('No se pudo crear la imagen.'));
  }

  async ngOnInit(): Promise<void> { await this.cargar(); }
  private async cargar(): Promise<void> {
    try {
      const [c, s, p] = await Promise.all([this.api.clientes(), this.api.saldos(), this.api.pagosClientes(this.lunes, sumarDias(this.lunes, 6))]);
      const ids = [...new Set(s.map((x) => x.venta_id))];
      const [vs, pv, yp] = await Promise.all([this.api.ventasPorIds(ids), this.api.pagosDeVentas(ids), this.api.yapesPendientes()]);
      this.yapesPendientes.set(yp);
      this.clientes.set(c);
      this.saldos.set(s);
      this.ventas.set(vs);
      this.pagos.set(p);
      this.pagosVentas.set(pv);
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
