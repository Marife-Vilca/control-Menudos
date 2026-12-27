import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { hoyISO } from '../../shared/fechas';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { ClienteM, MercadoService, Venta } from '../mercado/mercado.service';
import { AdminService, Canasta, CanastaConfig } from './admin.service';
import { AvisosService } from '../../core/avisos.service';

@Component({
  selector: 'app-admin-canastas',
  imports: [AvatarComponent],
  templateUrl: './canastas.page.html',
  styleUrls: ['../mercado/mercado.scss', './admin.scss', './canastas.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class CanastasPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly admin = inject(AdminService);
  private readonly mercado = inject(MercadoService);

  readonly anio = Number(hoyISO().slice(0, 4));
  readonly config = signal<CanastaConfig>({ anio: this.anio, tope_grande: 5000, costo_grande: 120, costo_normal: 60 });
  readonly clientes = signal<ClienteM[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly guardadas = signal<Canasta[]>([]);
  readonly filtro = signal<'todos' | 'grande' | 'normal' | 'falta'>('todos');
  readonly guardando = signal(false);
  readonly soles = soles;
  readonly plano = plano;

  readonly lista = computed(() => {
    const cfg = this.config();
    return this.clientes().filter((c) => c.activo).map((c) => {
      const total = this.ventas().filter((v) => v.cliente_id === c.id).reduce((a, v) => a + v.total, 0);
      const g = this.guardadas().find((x) => x.cliente_id === c.id);
      const auto: 'grande' | 'normal' = total >= cfg.tope_grande ? 'grande' : 'normal';
      const tipo = g?.cambiada_a_mano ? g.tipo : auto;
      return { c, total, tipo, aMano: !!g?.cambiada_a_mano, entregada: !!g?.entregada, id: g?.id };
    }).sort((a, b) => b.total - a.total);
  });
  /**
   * Monto sugerido para la canasta grande: que la reciba más o menos
   * la cuarta parte de los clientes que más compraron en el año.
   * Se redondea hacia abajo a S/ 500 para que esos clientes sí entren.
   */
  readonly sugerido = computed(() => {
    const totales = this.lista().map((x) => x.total).filter((t) => t > 0).sort((a, b) => b - a);
    if (totales.length < 2) return null;
    const corte = totales[Math.max(0, Math.ceil(totales.length * 0.25) - 1)];
    const monto = Math.max(500, Math.floor(corte / 500) * 500);
    const reciben = totales.filter((t) => t >= monto).length;
    return { monto, reciben, de: totales.length };
  });

  usarSugerido(): void {
    const s = this.sugerido();
    if (s) this.cambiarConfig('tope_grande', String(s.monto));
  }

  readonly nG = computed(() => this.lista().filter((x) => x.tipo === 'grande').length);
  readonly nN = computed(() => this.lista().filter((x) => x.tipo === 'normal').length);
  readonly costoTotal = computed(() => this.nG() * this.config().costo_grande + this.nN() * this.config().costo_normal);
  readonly entregadas = computed(() => this.lista().filter((x) => x.entregada).length);
  readonly visibles = computed(() => {
    const f = this.filtro();
    return this.lista().filter((x) => f === 'todos' || (f === 'falta' ? !x.entregada : x.tipo === f));
  });
  readonly filtros = computed(() => [
    { id: 'todos' as const, txt: `Todos (${this.lista().length})` }, { id: 'grande' as const, txt: `Grande (${this.nG()})` },
    { id: 'normal' as const, txt: `Normal (${this.nN()})` }, { id: 'falta' as const, txt: `Falta entregar (${this.lista().length - this.entregadas()})` },
  ]);

  async ngOnInit(): Promise<void> {
    try {
      const [cfg, c, v, g] = await Promise.all([
        this.admin.canastaConfig(this.anio), this.mercado.clientes(),
        this.mercado.ventas(`${this.anio}-01-01`, `${this.anio}-12-31`, { tipo: 'mayor' }), this.admin.canastas(this.anio),
      ]);
      if (cfg) this.config.set(cfg);
      this.clientes.set(c); this.ventas.set(v); this.guardadas.set(g);
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }

  cambiarConfig(campo: 'tope_grande' | 'costo_grande' | 'costo_normal', valor: string): void {
    const n = leerNumero(valor);
    if (n === null || n < 0) return;
    this.config.update((c) => ({ ...c, [campo]: n }));
    void this.guardarTodo();
  }

  /** Guarda la configuración y la lista (quién recibe cuál). */
  async guardarTodo(cambio?: { cliente_id: number; tipo: 'grande' | 'normal'; aMano: boolean }): Promise<void> {
    this.guardando.set(true);
    try {
      await this.admin.guardarConfig(this.config());
      const filas: Canasta[] = this.lista().map((x) => {
        const c = cambio?.cliente_id === x.c.id ? cambio : null;
        return { anio: this.anio, cliente_id: x.c.id, tipo: c ? c.tipo : x.tipo, cambiada_a_mano: c ? c.aMano : x.aMano, entregada: x.entregada };
      });
      await this.admin.guardarCanastas(filas);
      this.guardadas.set(await this.admin.canastas(this.anio));
      this.avisos.ok('Guardado ✓');
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { this.guardando.set(false); }
  }

  cambiarTipo(x: { c: ClienteM; tipo: 'grande' | 'normal' }): void {
    void this.guardarTodo({ cliente_id: x.c.id, tipo: x.tipo === 'grande' ? 'normal' : 'grande', aMano: true });
  }

  async entregar(x: { c: ClienteM; entregada: boolean; id?: number }): Promise<void> {
    if (!x.id) { await this.guardarTodo(); x = { ...x, id: this.guardadas().find((g) => g.cliente_id === x.c.id)?.id }; }
    if (!x.id) return;
    this.guardando.set(true);
    try {
      await this.admin.entregar(x.id, !x.entregada);
      this.guardadas.set(await this.admin.canastas(this.anio));
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.'); }
    finally { this.guardando.set(false); }
  }
}
