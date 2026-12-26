import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, hoyISO, sumarDias } from '../../shared/fechas';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { MAX_REDONDEO } from '../../shared/reglas';
import { ClienteM, MercadoService, Saldo } from '../mercado/mercado.service';
import { EspecialService, NotificacionYape, Yape } from './especial.service';

@Component({
  selector: 'app-especial-yapes',
  imports: [AvatarComponent],
  templateUrl: './yapes.page.html',
  styleUrls: ['../mercado/mercado.scss', './yapes.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class YapesPage implements OnInit {
  private readonly api = inject(EspecialService);
  private readonly mercado = inject(MercadoService);

  readonly hoy = hoyISO();
  readonly yapes = signal<Yape[]>([]);
  readonly clientes = signal<ClienteM[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly camal = signal<{ id: number; fecha: string; cliente_id: number | null; total: number; anterior?: number; cobrado: boolean; reemplazada_por?: number | null }[]>([]);
  readonly asignado = signal<Record<number, number>>({});
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly notifs = signal<NotificacionYape[]>([]);
  /** Yapes del celular que no se pudieron unir con una venta. */
  readonly sueltas = computed(() => this.notifs().filter((n) => n.estado === 'nueva'));
  readonly pagos = signal<{ venta_id: number; fecha: string; monto: number; metodo: string }[]>([]);
  readonly montos = signal<Record<number, string>>({});
  readonly metodosCamal = signal<Record<number, 'yape' | 'efectivo'>>({});
  readonly cobrando = signal<number | null>(null);
  readonly plano = plano;
  readonly soles = soles;
  readonly diaCorto = diaCorto;

  readonly pend = computed(() => this.yapes().filter((y) => !y.confirmado));
  readonly camalActivas = computed(() => this.camal().filter((c) => this.puedeCobrar(c)));
  readonly kPend = computed(() => this.pend().reduce((a, y) => a + y.monto, 0) + this.camalActivas().reduce((a, c) => a + this.debeCamal(c.id), 0));
  readonly kOk = computed(() => this.yapes().filter((y) => y.confirmado && y.fecha === this.hoy).reduce((a, y) => a + y.monto, 0));

  cliente(id: number | null): ClienteM | undefined { return this.clientes().find((c) => c.id === id); }
  clienteDe(y: Yape): number | null { return y.cliente_id ?? this.asignado()[y.id] ?? null; }
  /** Lo que quedaría debiendo la venta después de confirmar este Yape. */
  falta(y: Yape): number {
    if (!y.venta_id) return 0;
    const debe = this.saldos().find((s) => s.venta_id === y.venta_id)?.debe ?? 0;
    return y.pendiente ? Math.max(0, debe - y.monto) : debe;
  }
  sePuedeRedondear(y: Yape): boolean { return this.falta(y) <= MAX_REDONDEO + 0.004; }
  async noLlego(y: Yape): Promise<void> {
    if (!confirm(`¿Quitar el Yape de ${soles(y.monto)} de ${y.nombre_yape}? La deuda se mantiene.`)) return;
    this.error.set(null);
    try { await this.api.descartarYape(y.id); await this.cargar(); } catch (e) { this.mostrar(e); }
  }
  paga(y: Yape): string {
    if (!y.venta_id) return y.cliente_id ? 'pago a cuenta' : 'venta por menor';
    const s = this.saldos().find((x) => x.venta_id === y.venta_id);
    return s ? `venta del ${diaCorto(s.fecha)} · total ${soles(s.total)}` : 'venta pagada';
  }
  /** La notificación del celular que confirma este Yape, si llegó. */
  llegada(y: Yape): NotificacionYape | undefined { return this.notifs().find((n) => n.yape_id === y.id); }
  horaDe(n: NotificacionYape): string { return new Date(n.recibido_en).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }); }
  diaDe(n: NotificacionYape): string { return diaCorto(n.recibido_en.slice(0, 10)); }

  async esDe(n: NotificacionYape, v: string): Promise<void> {
    if (!v) return;
    this.error.set(null);
    try {
      await this.api.asignarNotificacion(n.id, Number(v));
      this.aviso.set(`Listo. La próxima vez reconozco a "${n.nombre_yape}" solo.`);
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }
  async ignorar(n: NotificacionYape): Promise<void> {
    try { await this.api.ignorarNotificacion(n.id); await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  hora(y: Yape): string { return (y.hora ?? '').slice(0, 5); }

  asignar(y: Yape, v: string): void { this.asignado.set({ ...this.asignado(), [y.id]: Number(v) }); }

  async confirmar(y: Yape, resultado: 'queda_debiendo' | 'redondeado' | null = null): Promise<void> {
    this.error.set(null);
    try {
      await this.api.confirmarYape(y, { cliente_id: this.clienteDe(y), resultado: this.falta(y) > 0.004 ? resultado ?? 'queda_debiendo' : null });
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  /** Helpers de las ventas del camal. */
  totalCamal(c: { total: number; anterior?: number }): number { return c.total + (c.anterior ?? 0); }
  limitePago(c: { fecha: string }): string { return sumarDias(c.fecha, 1); }
  vencio(c: { fecha: string }): boolean { return this.hoy > this.limitePago(c); }
  puedeCobrar(c: { fecha: string; cobrado: boolean; reemplazada_por?: number | null }): boolean {
    return !c.cobrado && !c.reemplazada_por && !this.vencio(c);
  }
  debeCamal(id: number): number { return this.saldos().find((s) => s.venta_id === id)?.debe ?? 0; }
  pagosCamal(id: number) { return this.pagos().filter((p) => p.venta_id === id); }
  montoCamal(id: number): string { return this.montos()[id] ?? plano(this.debeCamal(id)); }
  metodoCamal(id: number): 'yape' | 'efectivo' { return this.metodosCamal()[id] ?? 'yape'; }
  ponerMetodoCamal(id: number, m: 'yape' | 'efectivo'): void { this.metodosCamal.set({ ...this.metodosCamal(), [id]: m }); }
  escribir(id: number, e: Event): void { this.montos.set({ ...this.montos(), [id]: (e.target as HTMLInputElement).value }); }

  async llego(id: number): Promise<void> {
    const monto = leerNumero(this.montoCamal(id));
    if (monto === null || monto <= 0) return this.error.set('Escribe cuánto pagó.');
    const metodo = this.metodoCamal(id);
    this.error.set(null);
    this.cobrando.set(id);
    try {
      const queda = await this.api.cobrarCamal(id, monto, metodo);
      const { [id]: _, ...resto } = this.montos();
      this.montos.set(resto);
      const via = metodo === 'efectivo' ? 'en efectivo' : 'por Yape';
      this.aviso.set(queda > 0.004 ? `Anotado ${soles(monto)} ${via}. Queda debiendo ${soles(queda)}.` : `Anotado ${soles(monto)} ${via}. Ya pagó todo ✓`);
      await this.cargar();
    } catch (e) { this.mostrar(e); } finally { this.cobrando.set(null); }
  }

  async ngOnInit(): Promise<void> { await this.cargar(); }

  private async cargar(): Promise<void> {
    try {
      const desde = sumarDias(this.hoy, -7);
      const [y, c, s, v] = await Promise.all([this.api.yapes(desde), this.mercado.clientes(), this.mercado.saldos(), this.api.ventasCamalPorCobrar(desde)]);
      this.yapes.set(y); this.clientes.set(c); this.saldos.set(s); this.camal.set(v);
      const [p, n] = await Promise.all([this.api.pagosDeVentas(v.map((x) => x.id)), this.api.notificaciones(`${desde}T00:00:00`)]);
      this.pagos.set(p); this.notifs.set(n);
    } catch (e) { this.mostrar(e); }
  }
  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
