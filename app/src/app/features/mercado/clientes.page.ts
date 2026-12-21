import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { hoyISO, inicioMes } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { ClienteM, MercadoService, Saldo, Venta } from './mercado.service';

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
  private readonly api = inject(MercadoService);

  readonly colores = COLORES;
  readonly clientes = signal<ClienteM[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly ventasMes = signal<Venta[]>([]);
  readonly verActivos = signal(true);
  readonly nuevo = signal(false);
  readonly yapes = signal<string[]>([]);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  readonly soles = soles;
  f = { nombre: '', telefono: '', paga: 'dia' as 'dia' | 'semana', pasaje: '', referido: null as number | null, mercado: 'Mercado Central', color: null as string | null, yape: '' };

  readonly activos = computed(() => this.clientes().filter((c) => c.activo));
  readonly lista = computed(() => this.clientes().filter((c) => c.activo === this.verActivos()));
  readonly debe = (id: number) => this.saldos().filter((s) => s.cliente_id === id).reduce((a, s) => a + s.debe, 0);
  readonly aporte = (id: number) => this.ventasMes().filter((v) => v.cliente_id === id).reduce((a, v) => a + v.total, 0);
  readonly nombreDe = (id: number | null) => this.clientes().find((c) => c.id === id)?.nombre ?? '';

  async ngOnInit(): Promise<void> { await this.cargar(); }

  val(e: Event): string { return (e.target as HTMLInputElement).value; }
  agregarYape(): void {
    const y = this.f.yape.trim();
    if (y && !this.yapes().includes(y)) this.yapes.set([...this.yapes(), y]);
    this.f.yape = '';
  }
  quitarYape(y: string): void { this.yapes.set(this.yapes().filter((x) => x !== y)); }

  async guardar(): Promise<void> {
    const nombre = this.f.nombre.trim();
    if (!nombre) return this.error.set('Escribe el nombre del cliente.');
    this.agregarYape();
    this.guardando.set(true);
    this.error.set(null);
    try {
      await this.api.crearCliente({
        nombre, telefono: this.f.telefono.trim() || null, paga: this.f.paga, pasaje: leerNumero(this.f.pasaje.replace(/S\/\s*/i, '')) ?? 0,
        referido_por: this.f.referido, mercado: this.f.mercado || null, frecuente: !!this.f.color, color: this.f.color,
      }, this.yapes());
      this.f = { nombre: '', telefono: '', paga: 'dia', pasaje: '', referido: null, mercado: 'Mercado Central', color: null, yape: '' };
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
      const [c, s, v] = await Promise.all([this.api.clientes(), this.api.saldos(), this.api.ventas(inicioMes(hoy), hoy, { origen: 'mercado', tipo: 'mayor' })]);
      this.clientes.set(c); this.saldos.set(s); this.ventasMes.set(v);
    } catch (e) { this.mostrar(e); }
  }
  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
