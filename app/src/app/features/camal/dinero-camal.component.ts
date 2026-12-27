import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { hoyISO } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { Anotacion, anotaciones, totales } from './cobros-camal';
import { CobrosService } from './cobros.service';
import { ListaCobrosComponent } from './lista-cobros.component';

@Component({
  selector: 'app-dinero-camal',
  imports: [ListaCobrosComponent],
  template: `
    <div class="cab">
      <h2 class="paso__titulo">Dinero de clientes</h2>
      <input type="date" aria-label="Día a cuadrar" [value]="fecha()" (change)="fecha.set($any($event.target).value || hoy)" />
    </div>
    <div class="kpi-grid">
      <div class="kpi kpi--rol"><span class="kpi__label">Efectivo que recibiste</span><span class="kpi__valor">{{ soles(total().efectivo) }}</span></div>
      <div class="kpi"><span class="kpi__label">Yape anotado por ti</span><span class="kpi__valor">{{ soles(total().yape) }}</span></div>
      <div class="kpi kpi--arena"><span class="kpi__label">Marcado por Especial</span><span class="kpi__valor">{{ soles(total().especial) }}</span></div>
    </div>
    @if (pagos().length) {
      <app-lista-cobros [pagos]="pagos()" [conNombre]="true" (borrar)="borrar($event)" />
    } @else {
      <p class="vacio">Sin pagos este día.</p>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 14px; }
    .cab { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
    .cab h2 { margin: 0; }
    input { min-height: 40px; padding: 0 12px; border: 1.5px solid var(--line2); border-radius: 12px; background: var(--field); }
  `,
  host: { class: 'tarjeta' },
})
export class DineroCamalComponent {
  private readonly api = inject(CobrosService);

  readonly version = input(0);
  readonly cambio = output<void>();

  readonly hoy = hoyISO();
  readonly fecha = signal(this.hoy);
  readonly pagos = signal<Anotacion[]>([]);
  readonly total = computed(() => totales(this.pagos()));

  readonly soles = soles;

  constructor() {
    effect(() => {
      const fecha = this.fecha();
      this.version();
      void this.cargar(fecha);
    });
  }

  async borrar(a: Anotacion): Promise<void> {
    if (await this.api.borrar(a)) this.cambio.emit();
  }

  private async cargar(fecha: string): Promise<void> {
    const pagos = await this.api.pagos(fecha, fecha);
    if (fecha === this.fecha()) this.pagos.set(anotaciones(pagos));
  }
}
