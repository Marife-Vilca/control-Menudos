import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { finMes, hoyISO, inicioMes, sumarDias, textoMes } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { CamalService, OrdenPago, Proveedor, Trabajador, costoDia } from '../camal/camal.service';
import { ClienteM, MercadoService, Saldo } from '../mercado/mercado.service';
import { EspecialService } from '../especial/especial.service';
import { cargarDatos } from './datos';
import { Datos, cuenta } from './finanzas';
import { AvisosService } from '../../core/avisos.service';

@Component({
  selector: 'app-admin-finanzas',
  imports: [AvatarComponent],
  templateUrl: './finanzas.page.html',
  styleUrls: ['../mercado/mercado.scss', './admin.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class FinanzasPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly mercado = inject(MercadoService);
  private readonly camal = inject(CamalService);
  private readonly especial = inject(EspecialService);

  readonly hoy = hoyISO();
  readonly este = inicioMes(this.hoy);
  readonly anterior = inicioMes(sumarDias(this.este, -1));
  readonly mes = signal(this.este);
  readonly datos = signal<Datos | null>(null);
  readonly clientes = signal<ClienteM[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly provs = signal<Proveedor[]>([]);
  readonly trabs = signal<Trabajador[]>([]);
  readonly ordenes = signal<OrdenPago[]>([]);
  readonly soles = soles;
  readonly textoMes = (iso: string) => textoMes(iso).split(' ')[0];

  readonly hasta = computed(() => (this.mes() === this.este ? this.hoy : finMes(this.mes())));
  readonly c = computed(() => (this.datos() ? cuenta(this.datos()!, this.mes(), this.hasta()) : null));

  readonly aporte = computed(() => {
    const v = (this.datos()?.ventas ?? []).filter((x) => x.fecha >= this.mes() && x.fecha <= this.hasta() && x.cliente_id);
    const mapa = new Map<number, number>();
    for (const x of v) mapa.set(x.cliente_id!, (mapa.get(x.cliente_id!) ?? 0) + x.total);
    const total = [...mapa.values()].reduce((a, n) => a + n, 0) || 1;
    return [...mapa].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id, n]) => {
      const cl = this.clientes().find((x) => x.id === id);
      const debe = this.saldos().filter((s) => s.cliente_id === id).reduce((a, s) => a + s.debe, 0);
      return { cl, n, pct: Math.round((n / total) * 100), debe };
    }).filter((x) => x.cl);
  });

  readonly tablaProv = computed(() => {
    const dias = (this.datos()?.dias ?? []).filter((d) => d.fecha >= this.mes() && d.fecha <= this.hasta());
    return this.provs().map((p) => {
      const ds = dias.filter((d) => d.proveedor_id === p.id);
      if (!ds.length) return null;
      const cs = ds.map(costoDia);
      const conPeso = ds.flatMap((d) => d.menudos).filter((m) => m.peso_kg !== null).length;
      const kg = cs.reduce((a, x) => a + x.kg, 0);
      const costo = cs.reduce((a, x) => a + x.total, 0);
      const pagado = this.ordenes().filter((o) => o.proveedor_id === p.id && o.estado === 'pagada' && o.fecha >= this.mes() && o.fecha <= this.hasta())
        .reduce((a, o) => a + (o.pagado_monto ?? o.total), 0);
      return { p, men: conPeso, kg, xkg: kg ? (cs.reduce((a, x) => a + x.menudos, 0) / kg) : p.precio_kg, costo, pagado, debe: Math.max(0, costo - pagado) };
    }).filter((x): x is NonNullable<typeof x> => !!x);
  });

  readonly tablaTrab = computed(() => {
    const js = (this.datos()?.jornadas ?? []).filter((j) => j.fecha >= this.mes() && j.fecha <= this.hasta());
    const filas = this.trabs().map((t) => {
      const mis = js.filter((j) => j.trabajador_id === t.id);
      if (!mis.length) return null;
      const camal = mis.filter((j) => j.tipo === 'camal').reduce((a, j) => a + j.menudos * j.tarifa, 0);
      const chacra = mis.filter((j) => j.tipo === 'chacra').reduce((a, j) => a + j.menudos * j.tarifa, 0);
      return { n: t.nombre, men: String(mis.reduce((a, j) => a + j.menudos, 0)), camal: soles(camal), chacra: soles(chacra), total: camal + chacra };
    }).filter((x): x is NonNullable<typeof x> => !!x);
    const c = this.c();
    if (c && c.movilidad > 0) filas.push({ n: 'Movilidad (moto y flete)', men: '—', camal: '—', chacra: '—', total: c.movilidad });
    if (c && c.descarne > 0) filas.push({ n: 'Descarne', men: '—', camal: '—', chacra: '—', total: c.descarne });
    return filas;
  });

  async ngOnInit(): Promise<void> {
    try {
      const [d, cl, s, p, t, o] = await Promise.all([
        cargarDatos(this.mercado, this.camal, this.anterior, this.hoy), this.mercado.clientes(), this.mercado.saldos(),
        this.camal.proveedores(), this.camal.trabajadores(), this.especial.ordenes(),
      ]);
      this.datos.set(d); this.clientes.set(cl); this.saldos.set(s); this.provs.set(p); this.trabs.set(t); this.ordenes.set(o);
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
