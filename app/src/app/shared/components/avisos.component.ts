import { Component, inject } from '@angular/core';
import { AvisosService } from '../../core/avisos.service';

/** Capa flotante: notificaciones y "Guardando…". */
@Component({
  selector: 'app-avisos',
  template: `
    @if (avisos.ocupado()) {
      <div class="bloqueo" aria-hidden="true"></div>
    }
    <div class="pila" aria-live="polite">
      @if (avisos.ocupado()) {
        <div class="aviso"><span class="giro" aria-hidden="true"></span><p>Guardando…</p></div>
      }
      @for (a of avisos.lista(); track a.id) {
        <div class="aviso" [class.aviso--error]="a.tipo === 'error'" [attr.role]="a.tipo === 'error' ? 'alert' : 'status'">
          <span class="punto" aria-hidden="true">{{ a.tipo === 'ok' ? '✓' : '!' }}</span>
          <p>{{ a.texto }}</p>
          <button type="button" aria-label="Cerrar aviso" (click)="avisos.cerrar(a.id)">×</button>
        </div>
      }
    </div>
  `,
  styles: `
    .bloqueo { position: fixed; inset: 0; z-index: 99; cursor: progress; }
    .pila {
      position: fixed; z-index: 100; top: max(12px, env(safe-area-inset-top)); right: 16px;
      display: flex; flex-direction: column; gap: 8px; width: min(380px, calc(100vw - 32px)); pointer-events: none;
    }
    .aviso {
      pointer-events: auto; display: flex; align-items: center; gap: 12px; padding: 12px 14px;
      background: #fff; border: 1px solid #cdeadb; border-radius: 14px; color: #1b1f33;
      box-shadow: 0 10px 30px rgba(27, 31, 51, 0.16); font-size: 14px; font-weight: 600; line-height: 1.35;
      animation: entrar 180ms ease-out;
      p { margin: 0; flex: 1; }
      button { border: 0; background: none; color: #5b6178; font-size: 20px; line-height: 1; padding: 4px 6px; cursor: pointer; }
    }
    .aviso--error { border-color: #f2c9d6; }
    .punto, .giro { flex: none; width: 24px; height: 24px; border-radius: 999px; box-sizing: border-box; }
    .punto { display: grid; place-items: center; background: #e2f4ee; color: #0d6652; font-weight: 800; }
    .aviso--error .punto { background: #fbe7ee; color: #a12f63; }
    .giro { border: 3px solid #e1e5f2; border-top-color: #2f6bdb; animation: girar 700ms linear infinite; }
    @keyframes entrar { from { opacity: 0; transform: translateY(-8px); } }
    @keyframes girar { to { transform: rotate(360deg); } }
    @media (max-width: 720px) { .pila { right: 16px; left: 16px; width: auto; } }
    @media (prefers-reduced-motion: reduce) { .aviso { animation: none; } }
  `,
  host: { '(document:keydown)': 'alTeclear($event)' },
})
export class AvisosComponent {
  protected readonly avisos = inject(AvisosService);

  protected alTeclear(e: KeyboardEvent): void {
    if (this.avisos.ocupado() && (e.key === 'Enter' || (e.key === ' ' && e.target instanceof HTMLButtonElement))) {
      e.preventDefault();
    }
  }
}
