import { Component, ElementRef, inject, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AvatarComponent } from './avatar.component';
import { plano, soles } from '../numeros';

export interface LineaTicket { monto: number; txt: string; kg?: string }
export interface TotalTicket { txt: string; monto: string; tipo?: 'suma' | 'desc' | 'fuerte' }
export interface EstadoTicket { txt: string; sub: string; monto: number }

/** Un día dentro de un ticket de varias fechas. */
export interface BloqueTicket { fecha: string; grupos: ReturnType<typeof agrupar>; totales: TotalTicket[] }

/** Junta montos seguidos del mismo producto (sin kilos) bajo una llave, como la cuenta a mano. */
export function agrupar(lineas: LineaTicket[]) {
  const out: { txt: string; kg: string; montos: string[] }[] = [];
  for (const l of lineas) {
    const u = out[out.length - 1];
    if (u && !l.kg && !u.kg && u.txt === l.txt) u.montos.push(plano(l.monto));
    else out.push({ txt: l.txt, kg: l.kg ?? '', montos: [plano(l.monto)] });
  }
  return out;
}

/** Ticket con letra de cuaderno: "COMERCIAL VIRGEN DE CHAPI". */
@Component({
  selector: 'app-ticket-mano',
  imports: [AvatarComponent, NgTemplateOutlet],
  template: `
    <article class="tk" aria-label="Ticket">
      <span class="tk__marca">COMERCIAL VIRGEN DE CHAPI</span>
      <div class="tk__cab">
        <app-avatar [nombre]="nombre()" [color]="color()" [tam]="34" />
        <span class="tk__nombre">{{ nombre() }}</span>
        <div class="tk__meta"><span>{{ fecha() }}</span><span>{{ numero() }}</span></div>
      </div>
      @for (b of bloques(); track b.fecha) {
        <section class="tk__dia" [attr.aria-label]="'Compra del ' + b.fecha">
          <span class="tk__fecha">{{ b.fecha }}</span>
          <ng-container [ngTemplateOutlet]="lineas" [ngTemplateOutletContext]="{ $implicit: b.grupos }" />
          <ng-container [ngTemplateOutlet]="sumas" [ngTemplateOutletContext]="{ $implicit: b.totales }" />
        </section>
      } @empty {
        <ng-container [ngTemplateOutlet]="lineas" [ngTemplateOutletContext]="{ $implicit: grupos(), vacio: !grupos().length && totales()[0]?.txt !== 'anterior' }" />
      }
      <ng-container [ngTemplateOutlet]="sumas" [ngTemplateOutletContext]="{ $implicit: totales() }" />

      <ng-template #lineas let-lista let-vacio="vacio">
        <div class="tk__lineas">
          @for (g of lista; track $index) {
            <div class="tk__grupo">
              <div class="tk__montos">@for (m of g.montos; track $index) { <span>{{ m }}</span> }</div>
              <span [class.tk__llave]="g.montos.length > 1"></span>
              <span class="tk__txt">{{ g.txt }} @if (g.kg) { <small>{{ g.kg }}</small> }</span>
            </div>
          } @empty {
            @if (vacio) { <span class="tk__vacio">Toca un producto para agregarlo</span> }
          }
        </div>
      </ng-template>
      <ng-template #sumas let-lista>
        <div class="tk__totales">
          @for (t of lista; track $index) {
            <div class="tk__total" [class.tk__total--desc]="t.tipo === 'desc'">
              <span class="tk__num" [class.tk__num--suma]="t.tipo === 'suma' || t.tipo === 'fuerte'" [class.tk__num--fuerte]="t.tipo === 'fuerte'">{{ t.monto }}</span>
              <span></span><span>{{ t.txt }}</span>
            </div>
          }
        </div>
      </ng-template>
      @if (estado(); as e) {
        <div class="tk__estado" [class.tk__estado--debe]="e.monto > 0.004">
          <strong>{{ e.txt }}</strong><span>{{ e.sub }}</span><strong class="tk__estado-monto">{{ soles(e.monto) }}</strong>
        </div>
      }
    </article>
  `,
  styles: `
    :host { display: block; }
    .tk {
      background: #FFFDF8; border-radius: 10px; padding: 22px 24px; display: flex; flex-direction: column; gap: 14px;
      box-shadow: 0 14px 34px rgba(60, 40, 10, 0.12); color: #1B1F33;
      font-family: 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive;
    }
    .tk__marca { font-family: 'Plus Jakarta Sans', sans-serif; font-size: 11px; font-weight: 800; letter-spacing: 0.08em; color: #6B5430; text-align: center; }
    .tk__cab { display: flex; align-items: center; gap: 10px; border-bottom: 1.5px solid #D9D2C2; padding-bottom: 10px; }
    .tk__nombre { font-size: 19px; margin-right: auto; }
    .tk__meta { display: flex; flex-direction: column; align-items: flex-end; font-size: 12px; font-family: 'Plus Jakarta Sans', sans-serif; color: #5B6178; }
    .tk__lineas { display: flex; flex-direction: column; gap: 8px; min-height: 60px; }
    .tk__dia { display: flex; flex-direction: column; gap: 8px; .tk__lineas { min-height: 0; } }
    .tk__dia + .tk__dia { border-top: 1.5px dashed #D9D2C2; padding-top: 12px; }
    .tk__fecha { align-self: flex-start; font-size: 15px; font-weight: 700; text-decoration: underline; text-underline-offset: 4px; }
    .tk__grupo { display: grid; grid-template-columns: 112px 16px 1fr; column-gap: 10px; align-items: center; font-size: 17px; }
    .tk__montos { display: flex; flex-direction: column; align-items: flex-end; }
    .tk__llave { align-self: stretch; margin: 5px 0; border: 2px solid #1B1F33; border-left: 0; border-radius: 0 10px 10px 0; }
    .tk__txt small { font-size: 13px; color: #5B6178; }
    .tk__vacio { font-size: 14px; opacity: 0.6; }
    .tk__totales { display: flex; flex-direction: column; gap: 4px; }
    .tk__total { display: grid; grid-template-columns: 112px 16px 1fr; column-gap: 10px; align-items: baseline; font-size: 16px; }
    .tk__total--desc { color: #A12F63; }
    .tk__num { text-align: right; white-space: nowrap; font-weight: 600; }
    .tk__num--suma { border-top: 2px solid #1B1F33; padding-top: 6px; margin-top: 4px; }
    .tk__num--fuerte { font-weight: 800; font-size: 22px; }
    .tk__estado {
      display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-radius: 16px; background: var(--cs, #F1ECFE); color: var(--cd, #5B3FC4);
      font-family: 'Plus Jakarta Sans', sans-serif; font-size: 14px;
    }
    .tk__estado--debe { background: #F8F1E6; color: #6B5430; }
    .tk__estado-monto { margin-left: auto; font-size: 17px; }
  `,
})
export class TicketManoComponent {
  readonly el = inject(ElementRef<HTMLElement>);
  readonly nombre = input('');
  readonly color = input<string | null>(null);
  readonly fecha = input('');
  readonly numero = input('');
  readonly grupos = input<ReturnType<typeof agrupar>>([]);
  /** Con bloques, el ticket se muestra separado por fechas. */
  readonly bloques = input<BloqueTicket[]>([]);
  readonly totales = input<TotalTicket[]>([]);
  readonly estado = input<EstadoTicket | null>(null);
  readonly soles = soles;
}
