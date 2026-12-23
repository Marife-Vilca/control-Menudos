import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ClienteM, MercadoLugar, MercadoService } from './mercado.service';

/** Los mercados donde se entrega: agregar, cambiar nombre, desactivar. */
@Component({
  selector: 'app-mercado-mercados',
  imports: [FormsModule],
  templateUrl: './mercados.page.html',
  styleUrls: ['./mercado.scss', './mercados.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class MercadosPage implements OnInit {
  private readonly api = inject(MercadoService);

  readonly mercados = signal<MercadoLugar[]>([]);
  readonly clientes = signal<ClienteM[]>([]);
  readonly verActivos = signal(true);
  readonly nuevo = signal(false);
  readonly editando = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly guardando = signal(false);
  f = { nombre: '', nota: '' };
  e = { nombre: '', nota: '' };

  readonly activos = computed(() => this.mercados().filter((m) => m.activo));
  readonly lista = computed(() => this.mercados().filter((m) => m.activo === this.verActivos()));
  readonly sinMercado = computed(() => this.clientes().filter((c) => c.activo && !c.mercado_id).length);
  cuantos(id: number): number { return this.clientes().filter((c) => c.activo && c.mercado_id === id).length; }

  async ngOnInit(): Promise<void> { await this.cargar(); }

  async crear(): Promise<void> {
    const nombre = this.f.nombre.trim();
    if (!nombre) return this.error.set('Escribe el nombre del mercado.');
    this.guardando.set(true); this.error.set(null);
    try {
      await this.api.crearMercado(nombre, this.f.nota.trim() || null);
      this.aviso.set(`Listo: "${nombre}" ya se puede elegir en los clientes.`);
      this.f = { nombre: '', nota: '' };
      this.nuevo.set(false);
      await this.cargar();
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  editar(m: MercadoLugar): void { this.e = { nombre: m.nombre, nota: m.nota ?? '' }; this.editando.set(m.id); this.error.set(null); }

  async guardarEdicion(m: MercadoLugar): Promise<void> {
    const nombre = this.e.nombre.trim();
    if (!nombre) return this.error.set('El mercado necesita un nombre.');
    this.guardando.set(true); this.error.set(null);
    try {
      await this.api.actualizarMercado(m.id, { nombre, nota: this.e.nota.trim() || null });
      this.editando.set(null);
      await this.cargar();
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  async alternar(m: MercadoLugar): Promise<void> {
    try {
      await this.api.actualizarMercado(m.id, { activo: !m.activo });
      this.aviso.set(m.activo ? `"${m.nombre}" ya no sale para elegir. Sus clientes lo siguen teniendo.` : `"${m.nombre}" se puede elegir otra vez.`);
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  private async cargar(): Promise<void> {
    try {
      const [m, c] = await Promise.all([this.api.mercados(), this.api.clientes()]);
      this.mercados.set(m); this.clientes.set(c);
    } catch (e) { this.mostrar(e); }
  }
  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
