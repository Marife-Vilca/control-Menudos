import { Component, computed, input, output, signal } from '@angular/core';
import { AvatarComponent } from './avatar.component';

export interface OpcionCliente { id: number; nombre: string; color: string | null; detalle: string }

/** Minúsculas y sin tildes, para buscar "maria" y encontrar "María". */
export const normalizar = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Clientes como fichas, con buscador y lista con desplazamiento. */
@Component({
  selector: 'app-selector-cliente',
  imports: [AvatarComponent],
  templateUrl: './selector-cliente.component.html',
  styleUrls: ['../../features/mercado/mercado.scss', './selector-cliente.component.scss'],
})
export class SelectorClienteComponent {
  readonly clientes = input.required<OpcionCliente[]>();
  readonly seleccionado = input<number | null>(null);
  readonly elegir = output<number>();

  readonly busqueda = signal('');

  /** El elegido va primero para que siempre se vea. */
  readonly visibles = computed(() => {
    const q = normalizar(this.busqueda());
    const sel = this.seleccionado();
    return this.clientes()
      .filter((c) => c.id === sel || !q || normalizar(c.nombre).includes(q))
      .sort((a, b) => Number(b.id === sel) - Number(a.id === sel));
  });
  readonly sinResultados = computed(() => {
    const q = normalizar(this.busqueda());
    return !!q && !this.clientes().some((c) => normalizar(c.nombre).includes(q));
  });

  buscar(e: Event): void { this.busqueda.set((e.target as HTMLInputElement).value); }

  tomar(id: number): void {
    this.busqueda.set('');
    this.elegir.emit(id);
  }

  tomarPrimero(): void {
    const q = normalizar(this.busqueda());
    const primero = q ? this.clientes().find((c) => normalizar(c.nombre).includes(q)) : undefined;
    if (primero) this.tomar(primero.id);
  }
}
