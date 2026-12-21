import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { diaLargo, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { Atajo, Gasto, MercadoService } from './mercado.service';

type Cat = 'negocio' | 'casa';

@Component({
  selector: 'app-mercado-gastos',
  templateUrl: './gastos.page.html',
  styleUrls: ['./mercado.scss', './gastos.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class GastosPage implements OnInit {
  private readonly api = inject(MercadoService);

  readonly hoy = hoyISO();
  readonly fechaTxt = diaLargo(this.hoy);
  readonly lunes = lunesDe(this.hoy);
  readonly cat = signal<Cat>('negocio');
  readonly atajos = signal<Record<Cat, Atajo[]>>({ negocio: [], casa: [] });
  readonly marcados = signal<Set<number>>(new Set());
  readonly otros = signal<{ cat: Cat; nombre: string; monto: number }[]>([]);
  readonly editando = signal(false);
  readonly semana = signal<Gasto[]>([]);
  readonly recien = signal(false);
  readonly error = signal<string | null>(null);
  readonly guardando = signal(false);
  otroNombre = '';
  otroMonto = '';
  readonly soles = soles;

  readonly hoyLista = computed(() => this.semana().filter((g) => g.fecha === this.hoy).reverse());
  readonly semNeg = computed(() => this.semana().filter((g) => g.categoria === 'negocio').reduce((a, g) => a + g.monto, 0));
  readonly semCasa = computed(() => this.semana().filter((g) => g.categoria === 'casa').reduce((a, g) => a + g.monto, 0));
  readonly hoyTotal = computed(() => this.hoyLista().reduce((a, g) => a + g.monto, 0));
  readonly pend = computed(() => [
    ...[...this.atajos().negocio, ...this.atajos().casa].filter((a) => this.marcados().has(a.id))
      .map((a) => ({ cat: a.tipo as Cat, nombre: a.nombre ?? '', monto: a.monto })),
    ...this.otros(),
  ]);
  readonly pendTotal = computed(() => this.pend().reduce((a, g) => a + g.monto, 0));

  async ngOnInit(): Promise<void> {
    try {
      const [n, c] = await Promise.all([this.api.atajos('negocio'), this.api.atajos('casa')]);
      this.atajos.set({ negocio: n, casa: c });
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  alternar(a: Atajo): void {
    const s = new Set(this.marcados());
    if (s.has(a.id)) s.delete(a.id); else s.add(a.id);
    this.marcados.set(s);
  }

  async editar(a: Atajo, v: string): Promise<void> {
    const n = leerNumero(v);
    if (!n || n <= 0) return;
    try {
      await this.api.guardarAtajo(a.id, n);
      const lista = this.atajos();
      this.atajos.set({ ...lista, [this.cat()]: lista[this.cat()].map((x) => (x.id === a.id ? { ...x, monto: n } : x)) });
    } catch (e) { this.mostrar(e); }
  }

  agregarOtro(): void {
    const n = leerNumero(this.otroMonto);
    if (!this.otroNombre.trim() || !n || n <= 0) return this.error.set('Escribe qué pagaste y cuánto.');
    this.error.set(null);
    this.otros.set([...this.otros(), { cat: this.cat(), nombre: this.otroNombre.trim(), monto: n }]);
    this.otroNombre = '';
    this.otroMonto = '';
  }

  async guardar(): Promise<void> {
    this.guardando.set(true);
    try {
      await this.api.crearGastos(this.pend().map((g) => ({ fecha: this.hoy, categoria: g.cat, descripcion: g.nombre, monto: g.monto })));
      this.marcados.set(new Set());
      this.otros.set([]);
      this.recien.set(true);
      setTimeout(() => this.recien.set(false), 2500);
      await this.cargar();
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  async borrar(g: Gasto): Promise<void> {
    try { await this.api.borrarGasto(g.id); await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  private async cargar(): Promise<void> {
    this.semana.set(await this.api.gastos(this.lunes, sumarDias(this.lunes, 6)));
  }
  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
