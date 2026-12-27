import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { hoyISO, inicioMes } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { ClienteM, MercadoLugar, MercadoService, Saldo, Venta } from './mercado.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

const COLORES = [
  { c: '#4FB3E8', n: 'Celeste' }, { c: '#D9619F', n: 'Rosado' }, { c: '#2BB3A6', n: 'Verde agua' },
  { c: '#6B7A99', n: 'Gris azul' }, { c: '#B08463', n: 'Café' }, { c: '#8A9A3B', n: 'Oliva' },
];

@Component({
  selector: 'app-mercado-clientes',
  imports: [FormsModule, RouterLink, AvatarComponent],
  templateUrl: './clientes.page.html',
  styleUrls: ['./mercado.scss', './clientes.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class ClientesPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);

  readonly colores = COLORES;
  readonly clientes = signal<ClienteM[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly ventasMes = signal<Venta[]>([]);
  readonly verActivos = signal(true);
  readonly nuevo = signal(false);
  readonly yapes = signal<string[]>([]);
  readonly guardando = signal(false);
  readonly soles = soles;
  f = { nombre: '', telefono: '', paga: 'dia' as 'dia' | 'semana', pasaje: '', referido: null as number | null, mercadoId: null as number | null, color: null as string | null, yape: '' };

  readonly mercados = signal<MercadoLugar[]>([]);
  readonly filtroMercado = signal<number | 'todos' | 'sin'>('todos');
  /** Cliente que se está editando (null = nuevo). */
  readonly editando = signal<ClienteM | null>(null);
  readonly mercadosElegibles = computed(() => this.mercados().filter((m) => m.activo || m.id === this.f.mercadoId));

  readonly activos = computed(() => this.clientes().filter((c) => c.activo));
  readonly lista = computed(() => {
    const fm = this.filtroMercado();
    return this.clientes().filter((c) => c.activo === this.verActivos()
      && (fm === 'todos' || (fm === 'sin' ? !c.mercado_id : c.mercado_id === fm)));
  });
  readonly debe = (id: number) => this.saldos().filter((s) => s.cliente_id === id).reduce((a, s) => a + s.debe, 0);
  readonly aporte = (id: number) => this.ventasMes().filter((v) => v.cliente_id === id).reduce((a, v) => a + v.total, 0);
  readonly nombreDe = (id: number | null) => this.clientes().find((c) => c.id === id)?.nombre ?? '';

  private readonly borrador = borrador('mercado.clientes', {
    nuevo: this.nuevo,
    editando: this.editando,
    yapes: this.yapes,
    f: { leer: () => this.f, poner: (v: typeof this.f) => (this.f = v) },
  });

  async ngOnInit(): Promise<void> {
    await this.cargar();
    this.borrador.restaurar();
  }

  val(e: Event): string { return (e.target as HTMLInputElement).value; }
  agregarYape(): void {
    const y = this.f.yape.trim();
    if (y && !this.yapes().includes(y)) this.yapes.set([...this.yapes(), y]);
    this.f.yape = '';
  }
  quitarYape(y: string): void { this.yapes.set(this.yapes().filter((x) => x !== y)); }

  private vacio() { return { nombre: '', telefono: '', paga: 'dia' as 'dia' | 'semana', pasaje: '', referido: null as number | null, mercadoId: this.mercados().find((m) => m.activo)?.id ?? null, color: null as string | null, yape: '' }; }

  abrirNuevo(): void {
    if (this.nuevo() && !this.editando()) { this.nuevo.set(false); return; }
    this.editando.set(null); this.f = this.vacio(); this.yapes.set([]); this.nuevo.set(true);
  }

  editar(c: ClienteM): void {
    this.editando.set(c);
    this.f = { nombre: c.nombre, telefono: c.telefono ?? '', paga: c.paga, pasaje: c.pasaje ? c.pasaje.toFixed(2) : '', referido: c.referido_por,
      mercadoId: c.mercado_id, color: c.color, yape: '' };
    this.yapes.set(c.cliente_yapes.map((y) => y.nombre_yape));
    this.nuevo.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancelar(): void { this.nuevo.set(false); this.editando.set(null); }

  async guardar(): Promise<void> {
    const nombre = this.f.nombre.trim();
    if (!nombre) return this.avisos.error('Escribe el nombre del cliente.');
    this.agregarYape();
    this.guardando.set(true);
    try {
      const datos: Partial<ClienteM> = {
        nombre, telefono: this.f.telefono.trim() || null, paga: this.f.paga, pasaje: leerNumero(this.f.pasaje.replace(/S\/\s*/i, '')) ?? 0,
        referido_por: this.f.referido, mercado_id: this.f.mercadoId, frecuente: !!this.f.color, color: this.f.color,
      };
      if (!this.f.mercadoId) datos.mercado = null;
      const ed = this.editando();
      if (ed) {
        await this.api.actualizarCliente(ed.id, datos);
        const quedan = this.yapes();
        for (const y of ed.cliente_yapes) if (!quedan.includes(y.nombre_yape)) await this.api.quitarYapeCliente(y.id);
        await this.api.agregarYapesCliente(ed.id, quedan.filter((y) => !ed.cliente_yapes.some((x) => x.nombre_yape === y)));
      } else {
        await this.api.crearCliente(datos, this.yapes());
      }
      this.editando.set(null);
      this.f = this.vacio();
      this.yapes.set([]);
      this.nuevo.set(false);
      await this.cargar();
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  async alternar(c: ClienteM): Promise<void> {
    try { await this.api.actualizarCliente(c.id, { activo: !c.activo }); await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  private async cargar(): Promise<void> {
    try {
      const hoy = hoyISO();
      const [c, s, v, m] = await Promise.all([this.api.clientes(), this.api.saldos(), this.api.ventas(inicioMes(hoy), hoy, { tipo: 'mayor' }), this.api.mercados().catch(() => [])]);
      this.clientes.set(c); this.saldos.set(s); this.ventasMes.set(v); this.mercados.set(m);
    } catch (e) { this.mostrar(e); }
  }
  private mostrar(e: unknown): void { this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
