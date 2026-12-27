import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { hoyISO, sumarDias } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { Anotacion, anotaciones } from './cobros-camal';
import { CobrosService } from './cobros.service';
import { ListaCobrosComponent } from './lista-cobros.component';

@Component({
  selector: 'app-cuenta-camal',
  imports: [ListaCobrosComponent],
  template: `
    <div class="saldo">
      <span>Debe anterior</span>
      <strong>{{ soles(deuda()) }}</strong>
    </div>

    @if (deuda() > 0.004) {
      <form class="cobro" (submit)="anotar($event)">
        <label>
          <span>¿Pagó algo?</span>
          <input inputmode="decimal" placeholder="0.00" [value]="monto()" (input)="monto.set($any($event.target).value)" />
        </label>
        <div class="segmentado segmentado--gris" role="group" aria-label="Cómo pagó">
          <button type="button" [class.on]="metodo() === 'efectivo'" [attr.aria-pressed]="metodo() === 'efectivo'" (click)="metodo.set('efectivo')">Efectivo</button>
          <button type="button" [class.on]="metodo() === 'yape'" [attr.aria-pressed]="metodo() === 'yape'" (click)="metodo.set('yape')">Yape</button>
        </div>
        <button type="submit" class="btn" [disabled]="guardando() || !montoNum()">{{ guardando() ? 'Guardando…' : 'Anotar pago' }}</button>
      </form>
      @if (montoNum()) {
        <p class="queda">Queda: <strong>{{ soles(queda()) }}</strong></p>
      }
    }

    @if (pagos().length) {
      <div>
        <p class="titulo-lista">Pagos de los últimos 14 días</p>
        <app-lista-cobros [pagos]="pagos()" (borrar)="borrar($event)" />
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 14px; }
    .saldo { display: flex; justify-content: space-between; align-items: baseline; font-weight: 700; }
    .saldo strong { font-size: 24px; font-weight: 800; }
    .cobro { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; }
    label { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 120px; font-size: 12px; font-weight: 700; color: #5b6178; }
    input { width: 100%; box-sizing: border-box; min-height: 44px; padding: 0 12px; border: 1.5px solid var(--line2); border-radius: 12px; background: var(--field); font-size: 18px; font-weight: 700; }
    .queda, .titulo-lista { margin: 0; }
    .titulo-lista { font-size: 12px; font-weight: 800; color: #5b6178; margin-bottom: 4px; }
  `,
})
export class CuentaCamalComponent {
  private readonly api = inject(CobrosService);

  readonly clienteId = input.required<number>();
  readonly deuda = input.required<number>();
  /** Cambia cada vez que la pantalla vuelve a cargar sus datos. */
  readonly version = input(0);
  readonly cambio = output<void>();

  readonly monto = signal('');
  readonly metodo = signal<'efectivo' | 'yape'>('efectivo');
  readonly guardando = signal(false);
  readonly pagos = signal<Anotacion[]>([]);
  readonly montoNum = computed(() => Math.max(0, leerNumero(this.monto()) ?? 0));
  readonly queda = computed(() => Math.max(0, this.deuda() - this.montoNum()));

  readonly soles = soles;

  constructor() {
    let anterior: number | null = null;
    effect(() => {
      const id = this.clienteId();
      this.version();
      if (id !== anterior) this.monto.set('');
      anterior = id;
      void this.cargar(id);
    });
  }

  async anotar(e: Event): Promise<void> {
    e.preventDefault();
    const monto = Math.round(this.montoNum() * 100) / 100;
    if (!monto || this.guardando()) return;
    this.guardando.set(true);
    try {
      if (await this.api.cobrar(this.clienteId(), monto, this.metodo(), this.deuda())) {
        this.monto.set('');
        this.cambio.emit();
      }
    } finally {
      this.guardando.set(false);
    }
  }

  async borrar(a: Anotacion): Promise<void> {
    if (await this.api.borrar(a)) this.cambio.emit();
  }

  private async cargar(id: number): Promise<void> {
    const hoy = hoyISO();
    const pagos = await this.api.pagos(sumarDias(hoy, -14), hoy, id);
    if (id === this.clienteId()) this.pagos.set(anotaciones(pagos));
  }
}
