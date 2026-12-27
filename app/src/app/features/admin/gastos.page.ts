import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { deISO, diaCorto, finMes, hoyISO, inicioMes, lunesDe, sumarDias, textoMes } from '../../shared/fechas';
import { soles, solesRedondo } from '../../shared/numeros';
import { CamalService } from '../camal/camal.service';
import { MercadoService } from '../mercado/mercado.service';
import { cargarDatos } from './datos';
import { Datos } from './finanzas';
import { AvisosService } from '../../core/avisos.service';

const COL = { casa: '#D9C29A', mercado: '#7A56E0', camal: '#2F6BDB' };

@Component({
  selector: 'app-admin-gastos',
  imports: [RouterLink],
  templateUrl: './gastos.page.html',
  styleUrls: ['../mercado/mercado.scss', './admin.scss', './gastos.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class AdminGastosPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly mercado = inject(MercadoService);
  private readonly camal = inject(CamalService);

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly mesNombre = textoMes(this.hoy).split(' ')[0];
  readonly ver = signal<'sem' | 'mes'>('sem');
  readonly datos = signal<Datos | null>(null);
  readonly soles = soles;
  readonly col = COL;

  readonly desde = computed(() => (this.ver() === 'sem' ? this.lunes : inicioMes(this.hoy)));
  readonly hasta = computed(() => (this.ver() === 'sem' ? sumarDias(this.lunes, 6) : finMes(this.hoy)));

  /** Cada gasto con su grupo (casa, mercado o camal). */
  readonly items = computed(() => {
    const d = this.datos();
    if (!d) return [];
    const en = <T extends { fecha: string }>(x: T) => x.fecha >= this.desde() && x.fecha <= this.hasta();
    return [
      ...d.gastos.filter(en).map((g) => ({ fecha: g.fecha, grupo: g.categoria === 'casa' ? 'casa' as const : 'mercado' as const, n: g.descripcion || 'Otro', monto: g.monto })),
      ...d.jornadas.filter(en).filter((j) => j.menudos > 0).map((j) => ({ fecha: j.fecha, grupo: 'camal' as const, n: 'Lavado', monto: j.menudos * j.tarifa })),
      ...d.gastosCamal.filter(en).map((g) => ({ fecha: g.fecha, grupo: 'camal' as const, n: g.tipo === 'movilidad' ? 'Mototaxi' : g.tipo === 'flete' ? 'Flete' : g.tipo === 'descarne' ? 'Descarne' : 'Otro', monto: g.monto })),
    ];
  });
  readonly totales = computed(() => {
    const s = (g: string) => this.items().filter((i) => i.grupo === g).reduce((a, i) => a + i.monto, 0);
    return { casa: s('casa'), mercado: s('mercado'), camal: s('camal') };
  });
  readonly total = computed(() => this.totales().casa + this.totales().mercado + this.totales().camal);
  readonly kpis = computed(() => [
    { txt: 'Total', val: soles(this.total()), sub: this.ver() === 'sem' ? 'esta semana' : this.mesNombre.toLowerCase(), rol: true },
    { txt: 'Casa', val: soles(this.totales().casa), sub: 'no se resta de la ganancia' },
    { txt: 'Mercado', val: soles(this.totales().mercado), sub: 'gastos del negocio' },
    { txt: 'Camal', val: soles(this.totales().camal), sub: 'lavado, movilidad y descarne' },
  ]);
  readonly barras = computed(() => {
    const grupos = new Map<string, { casa: number; mercado: number; camal: number }>();
    if (this.ver() === 'sem') for (let i = 0; i < 6; i++) grupos.set(diaCorto(sumarDias(this.lunes, i)).slice(0, 3), { casa: 0, mercado: 0, camal: 0 });
    for (const it of this.items()) {
      const k = this.ver() === 'sem' ? diaCorto(it.fecha).slice(0, 3) : `Sem ${Math.floor((deISO(it.fecha).getDate() - 1) / 7) + 1}`;
      const g = grupos.get(k) ?? { casa: 0, mercado: 0, camal: 0 };
      g[it.grupo] += it.monto;
      grupos.set(k, g);
    }
    const lista = [...grupos].map(([txt, g]) => ({ txt, g, t: g.casa + g.mercado + g.camal }));
    const max = Math.max(1, ...lista.map((x) => x.t));
    return lista.map((x) => ({
      txt: x.txt, total: x.t ? solesRedondo(x.t) : '',
      partes: (['camal', 'mercado', 'casa'] as const).map((k) => ({ color: COL[k], alto: Math.round((x.g[k] / max) * 140) })).filter((p) => p.alto > 0),
    }));
  });
  readonly reparto = computed(() => {
    const t = this.total() || 1;
    return (['casa', 'mercado', 'camal'] as const).map((k) => ({ n: k === 'casa' ? 'Casa' : k === 'mercado' ? 'Mercado' : 'Camal', color: COL[k], pct: Math.round((this.totales()[k] / t) * 100) }));
  });
  readonly cats = computed(() => (['casa', 'mercado', 'camal'] as const).map((k) => {
    const mapa = new Map<string, number>();
    for (const it of this.items().filter((i) => i.grupo === k)) mapa.set(it.n, (mapa.get(it.n) ?? 0) + it.monto);
    const lista = [...mapa].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const max = Math.max(1, ...lista.map((x) => x[1]));
    return {
      n: k === 'casa' ? 'Casa' : k === 'mercado' ? 'Mercado' : 'Camal', total: this.totales()[k], color: COL[k],
      items: lista.map(([n, m]) => ({ n, monto: m, ancho: Math.round((m / max) * 100) })),
      ruta: k === 'camal' ? '/camal/jornada' : '/mercado/gastos', link: k === 'camal' ? 'Ver jornada del camal →' : 'Ver gastos del mercado →',
    };
  }));

  async ngOnInit(): Promise<void> {
    try {
      const desde = this.lunes < inicioMes(this.hoy) ? this.lunes : inicioMes(this.hoy);
      const hasta = sumarDias(this.lunes, 6) > finMes(this.hoy) ? sumarDias(this.lunes, 6) : finMes(this.hoy);
      this.datos.set(await cargarDatos(this.mercado, this.camal, desde, hasta));
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
