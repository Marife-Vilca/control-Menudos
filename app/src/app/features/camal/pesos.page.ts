import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';
import { InsigniasService } from '../../core/insignias.service';
import { diaCorto, diaLargo, hoyISO, sumarDias } from '../../shared/fechas';
import { leerNumero } from '../../shared/numeros';
import { CamalService, DiaCamal } from './camal.service';
import { agruparPorFecha } from './dias-por-fecha';

interface Edicion { id: number; fecha: string; cantidad: number }

@Component({
  selector: 'app-camal-pesos',
  templateUrl: './pesos.page.html',
  styleUrl: './pesos.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class PesosPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly camal = inject(CamalService);
  private readonly insignias = inject(InsigniasService);

  readonly dias = signal<DiaCamal[]>([]);
  readonly conteo = signal({ conPeso: 0, sinPeso: 0 });
  /** false: solo los que faltan pesar. true: también los ya pesados, para corregirlos. */
  readonly todos = signal(false);
  readonly abierto = signal<number | null>(null);
  readonly edicion = signal<Edicion | null>(null);
  readonly valores = signal<Record<number, string>>({});
  readonly guardando = signal(false);
  readonly cargando = signal(true);
  readonly grupos = computed(() => agruparPorFecha(this.dias()));

  readonly diaLargo = diaLargo;

  private readonly borrador = borrador('camal.pesos', {
    todos: this.todos,
    abierto: this.abierto,
    edicion: this.edicion,
    valores: this.valores,
  });

  async ngOnInit(): Promise<void> {
    this.borrador.restaurar();
    await this.cargar();
  }

  sinPeso(d: DiaCamal) {
    return d.menudos.filter((m) => m.peso_kg === null);
  }

  precio(d: DiaCamal): string {
    return (
      `S/ ${d.precio_kg.toFixed(2)}/kg · ` +
      (d.agua_por_menudo ? `agua S/ ${d.agua_por_menudo.toFixed(2)} c/u` : 'sin agua') +
      (d.tiene_lavador ? ` · lavador S/ ${d.tarifa_lavador.toFixed(2)} c/u` : '')
    );
  }

  async ver(todos: boolean): Promise<void> {
    this.todos.set(todos);
    await this.cargar();
  }

  alternar(d: DiaCamal): void {
    this.valores.set({});
    this.edicion.set(null);
    this.abierto.set(this.abierto() === d.id ? null : d.id);
  }

  poner(id: number, valor: string): void {
    this.valores.update((v) => ({ ...v, [id]: valor }));
  }

  alternarEdicion(d: DiaCamal): void {
    this.abierto.set(null);
    this.edicion.set(this.edicion()?.id === d.id ? null : { id: d.id, fecha: d.fecha, cantidad: d.menudos.length });
  }

  cambiarEdicion(cambios: Partial<Edicion>): void {
    this.edicion.update((e) => e && { ...e, ...cambios, cantidad: Math.max(1, cambios.cantidad ?? e.cantidad) });
  }

  async guardarEdicion(d: DiaCamal): Promise<void> {
    const e = this.edicion();
    if (!e || this.guardando()) return;
    if (e.fecha === d.fecha && e.cantidad === d.menudos.length) return this.avisos.error('No cambiaste nada.');
    const pesadosQueSeQuitan = d.menudos.length - this.sinPeso(d).length - e.cantidad;
    if (pesadosQueSeQuitan > 0 && !confirm(`Se borrarán ${pesadosQueSeQuitan} menudos que ya tienen peso. ¿Continuar?`)) return;

    this.guardando.set(true);
    try {
      if (e.fecha !== d.fecha && !(await this.confirmarUnion(d, e.fecha))) return;
      const notas = await this.camal.editarDia(d.id, e.fecha, e.cantidad);
      this.edicion.set(null);
      this.avisos.ok(`${d.proveedores?.nombre}: ${diaCorto(e.fecha)}, menudos corregidos.`);
      notas.forEach((n) => this.avisos.error(n));
      await this.cargar();
      void this.insignias.refrescar(['sinPeso']);
    } catch (error) {
      this.mostrar(error, 'No se pudo corregir.');
    } finally {
      this.guardando.set(false);
    }
  }

  async guardar(d: DiaCamal): Promise<void> {
    if (this.guardando()) return;
    const pesos: { id: number; peso_kg: number }[] = [];
    for (const m of this.sinPeso(d)) {
      const n = leerNumero(this.valores()[m.id] ?? '');
      if (n === null) continue;
      if (n <= 0) return this.avisos.error('Los pesos deben ser mayores que cero.');
      pesos.push({ id: m.id, peso_kg: n });
    }
    if (!pesos.length) return this.avisos.error('Escribe al menos un peso.');
    this.guardando.set(true);
    try {
      await this.camal.guardarPesos(pesos);
      this.avisos.ok(`${pesos.length} peso${pesos.length > 1 ? 's' : ''} guardado${pesos.length > 1 ? 's' : ''} de ${d.proveedores?.nombre}.`);
      this.abierto.set(null);
      this.valores.set({});
      await this.cargar();
      void this.insignias.refrescar(['sinPeso']);
    } catch (e) {
      this.mostrar(e, 'No se pudo guardar.');
    } finally {
      this.guardando.set(false);
    }
  }

  /** Avisa si en la fecha nueva ya hay un día de ese proveedor, porque se juntan. */
  private async confirmarUnion(d: DiaCamal, fecha: string): Promise<boolean> {
    const hay = (await this.camal.dias(fecha, fecha))
      .some((x) => x.proveedor_id === d.proveedor_id && x.especial === d.especial);
    return !hay || confirm(`El ${diaCorto(fecha)} ya hay un día de ${d.proveedores?.nombre}. Se van a juntar. ¿Continuar?`);
  }

  private async cargar(): Promise<void> {
    try {
      const hoy = hoyISO();
      const [dias, conteo] = await Promise.all([
        this.todos() ? this.camal.dias(sumarDias(hoy, -14), sumarDias(hoy, 7)) : this.camal.diasSinPeso(),
        this.camal.contarMenudos(),
      ]);
      this.dias.set(dias.filter((d) => d.menudos.length));
      this.conteo.set(conteo);
    } catch (e) {
      this.mostrar(e, 'No se pudo cargar.');
    } finally {
      this.cargando.set(false);
    }
  }

  private mostrar(e: unknown, alterno: string): void {
    this.avisos.error(e instanceof Error ? e.message : alterno);
  }
}
