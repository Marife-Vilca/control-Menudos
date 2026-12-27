import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { deISO, diaCorto, finMes, hoyISO, inicioMes, lunesDe, sumarDias, textoMes, textoSemana } from '../../shared/fechas';
import { soles, solesRedondo } from '../../shared/numeros';
import { ClienteM, Gasto, MercadoService, Saldo, Venta } from './mercado.service';
import { AvisosService } from '../../core/avisos.service';

@Component({
  selector: 'app-mercado-inicio',
  imports: [RouterLink, AvatarComponent],
  templateUrl: './inicio.page.html',
  styleUrls: ['./mercado.scss', '../camal/inicio.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class MercadoInicioPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);
  protected readonly auth = inject(AuthService);

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly periodo = signal<'semana' | 'mes'>('semana');
  readonly ventas = signal<Venta[]>([]);
  readonly gastos = signal<Gasto[]>([]);
  readonly clientes = signal<ClienteM[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly camal = signal({ semana: 0, mes: 0 });
  readonly soles = soles;

  readonly desde = computed(() => (this.periodo() === 'semana' ? this.lunes : inicioMes(this.hoy)));
  readonly hasta = computed(() => (this.periodo() === 'semana' ? sumarDias(this.lunes, 6) : finMes(this.hoy)));
  readonly rango = computed(() => (this.periodo() === 'semana' ? textoSemana(this.lunes) : textoMes(this.hoy)));
  private en = <T extends { fecha: string }>(xs: T[]) => xs.filter((x) => x.fecha >= this.desde() && x.fecha <= this.hasta());

  readonly k = computed(() => {
    const v = this.en(this.ventas());
    const total = v.reduce((a, x) => a + x.total, 0);
    const mercado = v.filter((x) => x.origen === 'mercado').reduce((a, x) => a + x.total, 0);
    const g = this.en(this.gastos());
    const negocio = g.filter((x) => x.categoria === 'negocio').reduce((a, x) => a + x.monto, 0);
    const casa = g.filter((x) => x.categoria === 'casa').reduce((a, x) => a + x.monto, 0);
    const camal = this.periodo() === 'semana' ? this.camal().semana : this.camal().mes;
    const porCobrar = this.saldos().reduce((a, s) => a + s.debe, 0);
    const nDeben = new Set(this.saldos().map((s) => s.cliente_id)).size;
    return {
      total, sub: `mercado ${solesRedondo(mercado).slice(3)} · camal ${solesRedondo(total - mercado).slice(3)}`,
      negocio, casa, camal, ganancia: total - camal - negocio, porCobrar, nDeben,
    };
  });

  readonly barras = computed(() => {
    const mapa = new Map<string, number>();
    for (const v of this.en(this.ventas())) {
      const k = this.periodo() === 'semana' ? diaCorto(v.fecha).replace(/\/\d+$/, '') : `Sem ${Math.floor((deISO(v.fecha).getDate() - 1) / 7) + 1}`;
      mapa.set(k, (mapa.get(k) ?? 0) + v.total);
    }
    const g = [...mapa].map(([etiqueta, valor]) => ({ etiqueta, valor }));
    const max = Math.max(1, ...g.map((x) => x.valor));
    return g.map((x) => ({ ...x, monto: solesRedondo(x.valor), alto: Math.max(4, Math.round((x.valor / max) * 120)) }));
  });

  readonly aporte = computed(() => {
    const mapa = new Map<number, number>();
    for (const v of this.en(this.ventas())) if (v.cliente_id) mapa.set(v.cliente_id, (mapa.get(v.cliente_id) ?? 0) + v.total);
    const lista = [...mapa].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) => ({ c: this.clientes().find((c) => c.id === id), n }));
    const max = Math.max(1, ...lista.map((x) => x.n));
    return lista.filter((x) => x.c).map((x) => ({ ...x, c: x.c!, txt: solesRedondo(x.n), ancho: Math.round((x.n / max) * 100) }));
  });

  readonly deben = computed(() => {
    const mapa = new Map<number, Saldo[]>();
    for (const s of this.saldos()) if (s.cliente_id) mapa.set(s.cliente_id, [...(mapa.get(s.cliente_id) ?? []), s]);
    return [...mapa].map(([id, ss]) => {
      const c = this.clientes().find((x) => x.id === id);
      const antigua = ss.map((s) => s.fecha).sort()[0];
      return { c, debe: ss.reduce((a, s) => a + s.debe, 0), dias: c?.paga === 'semana' ? 'cuenta semanal' : `desde ${diaCorto(antigua)} · paga al día` };
    }).filter((x) => x.c).sort((a, b) => b.debe - a.debe).slice(0, 6);
  });

  async ngOnInit(): Promise<void> {
    try {
      const desde = this.lunes < inicioMes(this.hoy) ? this.lunes : inicioMes(this.hoy);
      const hasta = sumarDias(this.lunes, 6) > finMes(this.hoy) ? sumarDias(this.lunes, 6) : finMes(this.hoy);
      const [v, g, c, s, cs, cm] = await Promise.all([
        this.api.ventas(desde, hasta), this.api.gastos(desde, hasta), this.api.clientes(), this.api.saldos(),
        this.api.costoCamal(this.lunes, sumarDias(this.lunes, 6)), this.api.costoCamal(inicioMes(this.hoy), finMes(this.hoy)),
      ]);
      this.ventas.set(v); this.gastos.set(g); this.clientes.set(c); this.saldos.set(s.filter((x) => x.origen === 'mercado'));
      this.camal.set({ semana: cs, mes: cm });
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
