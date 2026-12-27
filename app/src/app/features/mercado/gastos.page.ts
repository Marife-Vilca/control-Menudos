import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { diaLargo, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { Atajo, Gasto, MercadoService } from './mercado.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

type Cat = 'negocio' | 'casa';

@Component({
  selector: 'app-mercado-gastos',
  templateUrl: './gastos.page.html',
  styleUrls: ['./mercado.scss', './gastos.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class GastosPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);

  readonly hoy = hoyISO();
  readonly fechaTxt = diaLargo(this.hoy);
  readonly lunes = lunesDe(this.hoy);
  readonly cat = signal<Cat>('negocio');
  readonly atajos = signal<Record<Cat, Atajo[]>>({ negocio: [], casa: [] });
  readonly marcados = signal<Set<number>>(new Set());
  readonly otros = signal<{ cat: Cat; nombre: string; monto: number }[]>([]);
  readonly editando = signal(false);
  readonly creando = signal(false);
  readonly semana = signal<Gasto[]>([]);
  readonly guardando = signal(false);
  otroNombre = '';
  otroMonto = '';
  nuevaNombre = '';
  nuevaMonto = '';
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

  private readonly borrador = borrador('mercado.gastos', {
    cat: this.cat,
    marcados: this.marcados,
    otros: this.otros,
    creando: this.creando,
    otroNombre: { leer: () => this.otroNombre, poner: (v: typeof this.otroNombre) => (this.otroNombre = v) },
    otroMonto: { leer: () => this.otroMonto, poner: (v: typeof this.otroMonto) => (this.otroMonto = v) },
    nuevaNombre: { leer: () => this.nuevaNombre, poner: (v: typeof this.nuevaNombre) => (this.nuevaNombre = v) },
    nuevaMonto: { leer: () => this.nuevaMonto, poner: (v: typeof this.nuevaMonto) => (this.nuevaMonto = v) },
  });

  async ngOnInit(): Promise<void> {
    try {
      const [n, c] = await Promise.all([this.api.atajos('negocio'), this.api.atajos('casa')]);
      this.atajos.set({ negocio: n, casa: c });
      this.borrador.restaurar();
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  alternar(a: Atajo): void {
    const s = new Set(this.marcados());
    if (s.has(a.id)) s.delete(a.id); else s.add(a.id);
    this.marcados.set(s);
  }

  async renombrar(a: Atajo, input: HTMLInputElement): Promise<void> {
    const nombre = input.value.trim();
    if (!nombre) {
      input.value = a.nombre ?? '';
      return this.avisos.error('La tarjeta necesita un nombre.');
    }
    await this.cambiarTarjeta(a, { nombre });
  }

  async cambiarMonto(a: Atajo, input: HTMLInputElement): Promise<void> {
    const monto = leerNumero(input.value);
    if (!monto || monto <= 0) {
      input.value = String(a.monto);
      return this.avisos.error('Escribe un monto mayor que cero.');
    }
    await this.cambiarTarjeta(a, { monto });
  }

  async crearTarjeta(): Promise<void> {
    const nombre = this.nuevaNombre.trim();
    const monto = leerNumero(this.nuevaMonto);
    if (!nombre || !monto || monto <= 0) return this.avisos.error('Escribe el nombre y el monto de la tarjeta.');
    const cat = this.cat();
    try {
      const orden = Math.max(0, ...this.atajos()[cat].map((x) => x.orden)) + 1;
      const nueva = await this.api.crearAtajo({ tipo: cat, nombre, monto, orden });
      this.ponerLista(cat, [...this.atajos()[cat], nueva]);
      this.nuevaNombre = '';
      this.nuevaMonto = '';
      this.creando.set(false);
    } catch (e) { this.mostrar(e); }
  }

  async quitarTarjeta(a: Atajo): Promise<void> {
    if (!confirm(`¿Quitar la tarjeta "${a.nombre}"? Los gastos ya guardados se mantienen.`)) return;
    const cat = a.tipo as Cat;
    try {
      await this.api.borrarAtajo(a.id);
      this.ponerLista(cat, this.atajos()[cat].filter((x) => x.id !== a.id));
      if (this.marcados().has(a.id)) this.alternar(a);
    } catch (e) { this.mostrar(e); }
  }

  private async cambiarTarjeta(a: Atajo, cambios: Partial<Pick<Atajo, 'nombre' | 'monto'>>): Promise<void> {
    const cat = a.tipo as Cat;
    try {
      await this.api.actualizarAtajo(a.id, cambios);
      this.ponerLista(cat, this.atajos()[cat].map((x) => (x.id === a.id ? { ...x, ...cambios } : x)));
    } catch (e) { this.mostrar(e); }
  }

  private ponerLista(cat: Cat, lista: Atajo[]): void {
    this.atajos.update((t) => ({ ...t, [cat]: lista }));
  }

  agregarOtro(): void {
    const n = leerNumero(this.otroMonto);
    if (!this.otroNombre.trim() || !n || n <= 0) return this.avisos.error('Escribe qué pagaste y cuánto.');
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
      this.avisos.ok('Gastos guardados.');
      await this.cargar();
    } catch (e) { this.mostrar(e); } finally { this.guardando.set(false); }
  }

  async borrar(g: Gasto): Promise<void> {
    try { await this.api.borrarGasto(g.id); await this.cargar(); } catch (e) { this.mostrar(e); }
  }

  private async cargar(): Promise<void> {
    this.semana.set(await this.api.gastos(this.lunes, sumarDias(this.lunes, 6)));
  }
  private mostrar(e: unknown): void { this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
