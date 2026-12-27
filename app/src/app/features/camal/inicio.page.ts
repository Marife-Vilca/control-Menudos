import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { deISO, diaCorto, finMes, hoyISO, inicioMes, lunesDe, sumarDias, textoMes, textoSemana } from '../../shared/fechas';
import { soles, solesRedondo } from '../../shared/numeros';
import { CamalService, DiaCamal, GastoCamal, Jornada, OrdenPago, Proveedor, costoDia } from './camal.service';
import { AvisosService } from '../../core/avisos.service';

@Component({
  selector: 'app-camal-inicio',
  imports: [RouterLink, AvatarComponent],
  templateUrl: './inicio.page.html',
  styleUrl: './inicio.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class CamalInicioPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly camal = inject(CamalService);
  protected readonly auth = inject(AuthService);

  readonly periodo = signal<'semana' | 'mes'>('semana');
  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly dias = signal<DiaCamal[]>([]);
  readonly jornadas = signal<Jornada[]>([]);
  readonly gastos = signal<GastoCamal[]>([]);
  readonly proveedores = signal<Proveedor[]>([]);
  readonly ordenesSemana = signal<OrdenPago[]>([]);
  readonly anteriores = signal<OrdenPago[]>([]);
  readonly sinPesoTotal = signal(0);

  readonly soles = soles;

  readonly desde = computed(() => (this.periodo() === 'semana' ? this.lunes : inicioMes(this.hoy)));
  readonly hasta = computed(() => (this.periodo() === 'semana' ? sumarDias(this.lunes, 6) : finMes(this.hoy)));
  readonly rango = computed(() => (this.periodo() === 'semana' ? textoSemana(this.lunes) : textoMes(this.hoy)));

  readonly enPeriodo = computed(() => this.dias().filter((d) => d.fecha >= this.desde() && d.fecha <= this.hasta()));
  readonly kpis = computed(() => {
    const dias = this.enPeriodo();
    const c = dias.map(costoDia);
    const n = c.reduce((a, x) => a + x.n, 0);
    const sin = c.reduce((a, x) => a + x.sinPeso, 0);
    const anterior = this.periodo() === 'semana' ? this.anteriores().filter((o) => o.destinatario_tipo === 'proveedor').reduce((a, o) => a + o.total, 0) : 0;
    const enRango = <T extends { fecha: string }>(xs: T[]) => xs.filter((x) => x.fecha >= this.desde() && x.fecha <= this.hasta());
    const lavado = enRango(this.jornadas()).reduce((a, j) => a + j.menudos * j.tarifa, 0) + enRango(this.gastos()).reduce((a, g) => a + g.monto, 0);
    return { n, sub: `${n - sin} con peso · ${sin} sin peso`, pagar: c.reduce((a, x) => a + x.total, 0) + anterior, lavado };
  });

  readonly porProveedor = computed(() => {
    const filas = this.proveedores()
      .map((p) => ({ p, n: this.enPeriodo().filter((d) => d.proveedor_id === p.id).reduce((a, d) => a + d.menudos.length, 0) }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.n - a.n);
    const max = Math.max(1, ...filas.map((f) => f.n));
    return filas.map((f) => ({ ...f, ancho: Math.round((f.n / max) * 100) }));
  });

  readonly barras = computed(() => {
    let grupos: { etiqueta: string; valor: number }[];
    if (this.periodo() === 'semana') {
      const mapa = new Map<string, number>();
      for (const d of this.enPeriodo()) {
        const k = diaCorto(d.fecha).replace(/\/\d+$/, '') + (d.especial ? ' · especial' : '');
        mapa.set(k, (mapa.get(k) ?? 0) + costoDia(d).total);
      }
      grupos = [...mapa].map(([etiqueta, valor]) => ({ etiqueta, valor }));
    } else {
      const mapa = new Map<number, number>();
      for (const d of this.enPeriodo()) {
        const sem = Math.floor((deISO(d.fecha).getDate() - 1) / 7) + 1;
        mapa.set(sem, (mapa.get(sem) ?? 0) + costoDia(d).total);
      }
      grupos = [...mapa].sort((a, b) => a[0] - b[0]).map(([s, valor]) => ({ etiqueta: `Sem ${s}`, valor }));
    }
    const max = Math.max(1, ...grupos.map((g) => g.valor));
    return grupos.map((g) => ({ ...g, monto: solesRedondo(g.valor), alto: Math.max(4, Math.round((g.valor / max) * 120)) }));
  });

  readonly tablaSemana = computed(() => {
    const semana = this.dias().filter((d) => d.fecha >= this.lunes && d.fecha <= sumarDias(this.lunes, 6));
    return this.proveedores()
      .map((p) => {
        const ds = semana.filter((d) => d.proveedor_id === p.id);
        if (!ds.length) return null;
        const monto = ds.reduce((a, d) => a + costoDia(d).total, 0);
        const anterior = this.anteriores().filter((o) => o.destinatario_tipo === 'proveedor' && o.proveedor_id === p.id).reduce((a, o) => a + o.total, 0);
        const o = this.ordenesSemana().find((x) => x.destinatario_tipo === 'proveedor' && x.proveedor_id === p.id);
        const estado = o?.estado === 'pagada' ? '✓ Pagado' : o?.estado === 'enviada' ? 'Orden dada' : 'Por pagar';
        return { p, monto, anterior, total: o ? o.total : monto + anterior, estado, pagado: o?.estado === 'pagada' };
      })
      .filter((x): x is NonNullable<typeof x> => !!x);
  });

  async ngOnInit(): Promise<void> {
    try {
      const desde = this.lunes < inicioMes(this.hoy) ? this.lunes : inicioMes(this.hoy);
      const hasta = sumarDias(this.lunes, 6) > finMes(this.hoy) ? sumarDias(this.lunes, 6) : finMes(this.hoy);
      const [dias, jor, gas, prov, ord, ant, conteo] = await Promise.all([
        this.camal.dias(desde, hasta),
        this.camal.jornadas(desde, hasta),
        this.camal.gastos(desde, hasta),
        this.camal.proveedores(),
        this.camal.ordenes(this.lunes, sumarDias(this.lunes, 6)),
        this.camal.ordenesPendientesAntes(this.lunes),
        this.camal.contarMenudos(),
      ]);
      this.dias.set(dias);
      this.jornadas.set(jor);
      this.gastos.set(gas);
      this.proveedores.set(prov);
      this.ordenesSemana.set(ord);
      this.anteriores.set(ant);
      this.sinPesoTotal.set(conteo.sinPeso);
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }
}
