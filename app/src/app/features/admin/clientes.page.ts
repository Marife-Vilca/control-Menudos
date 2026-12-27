import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { deISO, hoyISO, sumarDias } from '../../shared/fechas';
import { soles, solesRedondo } from '../../shared/numeros';
import { ClienteM, MercadoService, Venta } from '../mercado/mercado.service';
import { AvisosService } from '../../core/avisos.service';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

@Component({
  selector: 'app-admin-clientes',
  imports: [RouterLink, AvatarComponent],
  templateUrl: './clientes.page.html',
  styleUrls: ['../mercado/mercado.scss', './admin.scss', './clientes.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class AdminClientesPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);

  readonly hoy = hoyISO();
  readonly anio = this.hoy.slice(0, 4);
  readonly clientes = signal<ClienteM[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly primera = signal(new Map<number, string>());
  readonly guardando = signal<number | null>(null);
  readonly soles = soles;

  private delAnio = computed(() => this.ventas().filter((v) => v.fecha.startsWith(this.anio)));

  readonly meses = computed(() => {
    const t = Array(12).fill(0) as number[];
    for (const v of this.delAnio()) t[Number(v.fecha.slice(5, 7)) - 1] += v.total;
    const hasta = Number(this.hoy.slice(5, 7));
    const max = Math.max(1, ...t);
    return t.slice(0, hasta).map((x, i) => ({ txt: MESES[i], lbl: x ? solesRedondo(x) : '', alto: Math.max(2, Math.round((x / max) * 150)), mejor: x === max && x > 0 }));
  });
  readonly mejorMes = computed(() => {
    const m = this.meses().find((x) => x.mejor);
    return m ? MESES_L[MESES.indexOf(m.txt)] : '—';
  });

  readonly lista = computed(() => this.clientes().filter((c) => c.activo).map((c) => {
    const vs = this.delAnio().filter((v) => v.cliente_id === c.id);
    const t = Array(12).fill(0) as number[];
    for (const v of vs) t[Number(v.fecha.slice(5, 7)) - 1] += v.total;
    const total = t.reduce((a, x) => a + x, 0);
    const max = Math.max(1, ...t);
    const mejor = t.indexOf(Math.max(...t));
    return { c, total, spark: t.slice(0, Number(this.hoy.slice(5, 7))).map((x) => Math.max(2, Math.round((x / max) * 28))), mejor: total ? `más en ${MESES_L[mejor]}` : 'sin compras', nuevo: this.esNuevo(c.id) };
  }).filter((x) => x.total > 0).sort((a, b) => b.total - a.total));

  readonly nuevos = computed(() => this.clientes().filter((c) => this.esNuevo(c.id)).map((c) => {
    const f = this.primera().get(c.id)!;
    const total = this.ventas().filter((v) => v.cliente_id === c.id).reduce((a, v) => a + v.total, 0);
    return { c, sub: `primera compra ${deISO(f).getDate()} de ${MESES_L[deISO(f).getMonth()]}`, total };
  }));

  readonly ausentes = computed(() => {
    const ultima = new Map<number, string>();
    for (const v of this.ventas()) if (v.cliente_id && (ultima.get(v.cliente_id) ?? '') < v.fecha) ultima.set(v.cliente_id, v.fecha);
    const limite = sumarDias(this.hoy, -30);
    return this.clientes().filter((c) => ultima.has(c.id) && ultima.get(c.id)! < limite || (!c.activo)).map((c) => {
      const u = ultima.get(c.id);
      const dias = u ? Math.round((deISO(this.hoy).getTime() - deISO(u).getTime()) / 86400000) : null;
      return { c, sub: dias !== null ? `última compra hace ${dias} días` : 'sin compras' };
    });
  });

  readonly kpis = computed(() => {
    const activos = this.clientes().filter((c) => c.activo).length;
    return [
      { txt: 'Clientes activos', val: String(activos), sub: `${this.clientes().length - activos} desactivados` },
      { txt: 'Nuevos este mes', val: String(this.nuevos().length), sub: 'últimos 30 días' },
      { txt: 'Ya no compran', val: String(this.ausentes().filter((a) => a.c.activo).length), sub: 'más de 30 días' },
      { txt: 'Mes que más se vende', val: this.mejorMes(), sub: this.anio },
    ];
  });

  private esNuevo(id: number): boolean {
    const f = this.primera().get(id);
    return !!f && f >= sumarDias(this.hoy, -30);
  }

  async ngOnInit(): Promise<void> {
    try {
      const desde = `${Number(this.anio) - 1}-01-01`;
      const [c, v] = await Promise.all([this.api.clientes(), this.api.ventas(desde, this.hoy, { tipo: 'mayor' })]);
      this.clientes.set(c); this.ventas.set(v);
      const p = new Map<number, string>();
      for (const x of v) if (x.cliente_id && (!p.has(x.cliente_id) || p.get(x.cliente_id)! > x.fecha)) p.set(x.cliente_id, x.fecha);
      this.primera.set(p);
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }

  async cambiarActivo(c: ClienteM): Promise<void> {
    this.guardando.set(c.id);
    try {
      await this.api.actualizarCliente(c.id, { activo: !c.activo });
      this.clientes.update((xs) => xs.map((x) => (x.id === c.id ? { ...x, activo: !c.activo } : x)));
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { this.guardando.set(null); }
  }
}
