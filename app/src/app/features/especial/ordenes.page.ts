import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { TicketManoComponent, agrupar } from '../../shared/components/ticket-mano.component';
import { ddmm, diaCorto, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { CamalService, DiaCamal, GastoCamal, Jornada, OrdenPago, Proveedor, costoDia, ultimasPorDestino } from '../camal/camal.service';
import { EspecialService } from './especial.service';
import { AvisosService } from '../../core/avisos.service';

type Metodo = 'yape' | 'efectivo' | 'transferencia';

@Component({
  selector: 'app-especial-ordenes',
  imports: [AvatarComponent, TicketManoComponent],
  templateUrl: './ordenes.page.html',
  styleUrl: '../mercado/mercado.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class OrdenesPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(EspecialService);
  private readonly camal = inject(CamalService);
  private readonly ticketCmp = viewChild(TicketManoComponent);

  readonly lunes = lunesDe(hoyISO());
  readonly ordenes = signal<OrdenPago[]>([]);
  readonly proveedores = signal<Proveedor[]>([]);
  readonly dias = signal<DiaCamal[]>([]);
  readonly jornadas = signal<Jornada[]>([]);
  readonly gastos = signal<GastoCamal[]>([]);
  readonly ver = signal<'pend' | 'pag'>('pend');
  readonly sel = signal<number | null>(null);
  readonly metodo = signal<Metodo>('yape');
  readonly pago = signal('');
  readonly guardando = signal(false);
  readonly soles = soles;
  readonly plano = plano;
  readonly metodos: { m: Metodo; txt: string }[] = [{ m: 'yape', txt: 'Yape' }, { m: 'efectivo', txt: 'Efectivo' }, { m: 'transferencia', txt: 'Transferencia' }];

  /** Solo la última orden de cada uno: las anteriores ya van sumadas como "anterior". */
  readonly pendientes = computed(() => ultimasPorDestino(this.ordenes()).filter((o) => o.estado === 'enviada'));
  readonly pagadas = computed(() => this.ordenes().filter((o) => o.estado === 'pagada' && o.fecha >= sumarDias(this.lunes, -28)));
  readonly lista = computed(() => (this.ver() === 'pend' ? this.pendientes() : this.pagadas()));
  readonly actual = computed(() => this.lista().find((o) => o.id === this.sel()) ?? this.lista()[0] ?? null);
  readonly kPagar = computed(() => this.pendientes().reduce((a, o) => a + o.total, 0));
  readonly kPagado = computed(() => this.ordenes().filter((o) => o.estado === 'pagada' && (o as { pagado_en?: string }).pagado_en && (o as { pagado_en?: string }).pagado_en!.slice(0, 10) >= this.lunes)
    .reduce((a, o) => a + (o.pagado_monto ?? o.total), 0));
  readonly montoPago = computed(() => (this.pago() === '' ? this.actual()?.total ?? 0 : leerNumero(this.pago()) ?? 0));
  readonly falta = computed(() => Math.max(0, (this.actual()?.total ?? 0) - this.montoPago()));

  readonly ticket = computed(() => {
    const o = this.actual();
    if (!o) return null;
    const hasta = sumarDias(o.fecha, 6);
    const enSemana = <T extends { fecha: string }>(x: T) => x.fecha >= o.fecha && x.fecha <= hasta;
    let lineas: { monto: number; txt: string; kg?: string }[] = [];
    if (o.destinatario_tipo === 'proveedor') {
      lineas = this.dias().filter((d) => d.proveedor_id === o.proveedor_id && enSemana(d))
        .map((d) => { const c = costoDia(d); return { monto: c.total, txt: diaCorto(d.fecha), kg: `${c.kg.toFixed(1)} kg` }; });
    } else if (o.destinatario_tipo === 'trabajador') {
      lineas = this.jornadas().filter((j) => j.trabajador_id === o.trabajador_id && enSemana(j) && j.menudos > 0)
        .map((j) => ({ monto: j.menudos * j.tarifa, txt: diaCorto(j.fecha), kg: `${j.menudos} menudos` }));
    } else {
      const tipos = o.destinatario_tipo === 'descarne' ? ['descarne'] : ['movilidad', 'flete'];
      lineas = this.gastos().filter((g) => tipos.includes(g.tipo) && enSemana(g))
        .map((g) => ({ monto: g.monto, txt: g.tipo === 'flete' ? 'Flete' : g.tipo === 'movilidad' ? 'Mototaxi' : diaCorto(g.fecha), kg: g.tipo === 'descarne' ? `${g.cantidad} cabezas` : '' }));
    }
    if (!lineas.length) lineas = [{ monto: o.monto, txt: 'Semana' }];
    const totales = [
      { txt: '', monto: plano(o.monto), tipo: 'suma' as const },
      ...(o.anterior > 0 ? [{ txt: 'anterior', monto: plano(o.anterior) }] : []),
      { txt: '', monto: plano(o.total), tipo: 'fuerte' as const },
    ];
    const pagado = o.estado === 'pagada';
    const queda = pagado ? Math.max(0, o.total - (o.pagado_monto ?? o.total)) : o.total;
    return {
      grupos: agrupar(lineas), totales, nombre: this.nombre(o), color: this.color(o),
      fecha: `${ddmm(o.fecha)} al ${ddmm(sumarDias(o.fecha, 5))}`, numero: 'ORDEN DE PAGO',
      estado: pagado
        ? { txt: 'Pagado', sub: `· ${o.metodo ?? ''}${queda > 0 ? ' · quedó ' + soles(queda) : ''}`, monto: 0 }
        : { txt: 'Por pagar', sub: '', monto: o.total },
    };
  });

  async ngOnInit(): Promise<void> { await this.cargar(); }

  nombre(o: OrdenPago): string {
    return o.destinatario_nombre ?? this.proveedores().find((p) => p.id === o.proveedor_id)?.nombre ?? o.destinatario_tipo;
  }
  color(o: OrdenPago): string | null { return this.proveedores().find((p) => p.id === o.proveedor_id)?.color ?? null; }
  sub(o: OrdenPago): string {
    const tipo = { proveedor: 'Proveedor', trabajador: 'Lavador', descarne: 'Descarne', movilidad: 'Movilidad' }[o.destinatario_tipo];
    return `${tipo} · semana del ${ddmm(o.fecha)}${o.anterior > 0 ? ' + anterior' : ''}`;
  }
  val(e: Event): string { return (e.target as HTMLInputElement).value; }
  elegir(o: OrdenPago): void { this.sel.set(o.id); this.pago.set(''); }

  async pagar(): Promise<void> {
    const o = this.actual();
    if (!o || this.montoPago() <= 0) return this.avisos.error('Escribe cuánto pagaste.');
    this.guardando.set(true);
    try {
      await this.api.pagarOrden(o.id, this.metodo(), Math.min(this.montoPago(), o.total));
      this.avisos.ok(`${this.nombre(o)}: pagado ✓${this.falta() > 0 ? ` (quedan ${soles(this.falta())} para la próxima semana)` : ''}`);
      this.pago.set('');
      this.sel.set(null);
      await this.cargar();
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.'); } finally { this.guardando.set(false); }
  }

  async imagen(): Promise<void> {
    const el = this.ticketCmp()?.el.nativeElement as HTMLElement | undefined;
    if (el) await guardarComoImagen(el, `orden-${this.ticket()?.nombre ?? ''}`).catch(() => this.avisos.error('No se pudo crear la imagen.'));
  }

  private async cargar(): Promise<void> {
    try {
      const desde = sumarDias(this.lunes, -35);
      const hasta = sumarDias(this.lunes, 6);
      const [o, p, d, j, g] = await Promise.all([this.api.ordenes(), this.camal.proveedores(), this.camal.dias(desde, hasta), this.camal.jornadas(desde, hasta), this.camal.gastos(desde, hasta)]);
      this.ordenes.set(o); this.proveedores.set(p); this.dias.set(d); this.jornadas.set(j); this.gastos.set(g);
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
