import { Component, input, output } from '@angular/core';
import { diaCorto } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { Anotacion } from './cobros-camal';

@Component({
  selector: 'app-lista-cobros',
  template: `
    <ul>
      @for (a of pagos(); track a.id) {
        <li>
          <span class="quien">
            <strong>{{ conNombre() ? a.cliente : diaCorto(a.fecha) }}</strong>
            <small>{{ a.metodo === 'yape' ? 'Yape' : 'Efectivo' }} · {{ a.delCamal ? 'anotó Camal' : 'marcó Especial' }}</small>
          </span>
          <span class="monto">{{ soles(a.monto) }}</span>
          @if (a.delCamal) {
            <button type="button" [attr.aria-label]="'Borrar pago de ' + soles(a.monto) + ' de ' + a.cliente" (click)="borrar.emit(a)">✕</button>
          } @else {
            <span class="hueco"></span>
          }
        </li>
      }
    </ul>
  `,
  styles: `
    ul { margin: 0; padding: 0; list-style: none; max-height: 260px; overflow-y: auto; }
    li { display: flex; align-items: center; gap: 12px; padding: 8px 0; border-top: 1px solid var(--line); }
    .quien { flex: 1; display: flex; flex-direction: column; min-width: 0; font-size: 14px; }
    small { color: #5b6178; font-size: 12px; }
    .monto { font-weight: 800; white-space: nowrap; }
    button, .hueco { width: 36px; height: 36px; flex: none; }
    button { border: 0; border-radius: 10px; background: #fbe7ee; color: #a12f63; cursor: pointer; }
  `,
})
export class ListaCobrosComponent {
  readonly pagos = input.required<Anotacion[]>();
  /** true: muestra el cliente. false: muestra la fecha. */
  readonly conNombre = input(false);
  readonly borrar = output<Anotacion>();

  readonly soles = soles;
  readonly diaCorto = diaCorto;
}
