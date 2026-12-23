import { Component, DestroyRef, inject, signal } from '@angular/core';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

interface EventoInstalar extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

const OCULTO = 'vc_instalar_oculto';

/**
 * Avisos de la app instalable:
 *  - "Instalar app" cuando el navegador lo permite (Android / computadora).
 *  - En iPhone, cómo agregarla a la pantalla de inicio.
 *  - "Hay una versión nueva" para que la app instalada nunca quede vieja.
 */
@Component({
  selector: 'app-instalar',
  template: `
    @if (nueva()) {
      <div class="aviso" role="status">
        <span>Hay una versión nueva de la app.</span>
        <button type="button" class="si" (click)="actualizar()">Actualizar</button>
      </div>
    } @else if (evento() && !oculto()) {
      <div class="aviso" role="status">
        <span>Instala la app en este equipo para abrirla como una aplicación.</span>
        <button type="button" class="si" (click)="instalar()">Instalar app</button>
        <button type="button" class="no" aria-label="Ahora no" (click)="ocultar()">✕</button>
      </div>
    } @else if (iphone() && !oculto()) {
      <div class="aviso" role="status">
        <span>Para instalarla: toca <strong>Compartir</strong> y luego <strong>Agregar a pantalla de inicio</strong>.</span>
        <button type="button" class="no" aria-label="Entendido" (click)="ocultar()">✕</button>
      </div>
    }
  `,
  styles: `
    .aviso { position: fixed; z-index: 1000; left: 50%; bottom: 16px; transform: translateX(-50%); width: min(560px, calc(100% - 24px));
      display: flex; align-items: center; gap: 10px; padding: 12px 12px 12px 18px; border-radius: 20px;
      background: #1B1550; color: #FFFFFF; font: 600 15px/1.35 inherit; box-shadow: 0 12px 32px rgba(27, 21, 80, .35); }
    span { flex: 1; }
    button { border: 0; cursor: pointer; font: inherit; border-radius: 999px; min-height: 44px; }
    .si { background: #C9BEFF; color: #1B1550; font-weight: 800; padding: 0 18px; white-space: nowrap; }
    .no { background: transparent; color: #FFFFFF; width: 44px; font-size: 18px; }
    @media (max-width: 720px) { .aviso { bottom: calc(84px + env(safe-area-inset-bottom)); } }
  `,
})
export class AppInstalarComponent {
  private readonly sw = inject(SwUpdate, { optional: true });
  readonly evento = signal<EventoInstalar | null>(null);
  readonly nueva = signal(false);
  readonly oculto = signal(localStorage.getItem(OCULTO) === '1');
  readonly iphone = signal(
    /iphone|ipad|ipod/i.test(navigator.userAgent) && !(navigator as Navigator & { standalone?: boolean }).standalone
      && !matchMedia('(display-mode: standalone)').matches,
  );

  constructor() {
    const guardar = (e: Event) => { e.preventDefault(); this.evento.set(e as EventoInstalar); };
    const instalada = () => { this.evento.set(null); this.iphone.set(false); };
    addEventListener('beforeinstallprompt', guardar);
    addEventListener('appinstalled', instalada);
    inject(DestroyRef).onDestroy(() => { removeEventListener('beforeinstallprompt', guardar); removeEventListener('appinstalled', instalada); });

    const sw = this.sw;
    if (sw?.isEnabled) {
      sw.versionUpdates.pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY')).subscribe(() => this.nueva.set(true));
      sw.unrecoverable.subscribe(() => location.reload());
      // Revisar si hay versión nueva al abrir y cada 30 minutos.
      const revisar = () => sw.checkForUpdate().catch(() => undefined);
      revisar();
      const t = setInterval(revisar, 30 * 60 * 1000);
      inject(DestroyRef).onDestroy(() => clearInterval(t));
    }
  }

  async instalar(): Promise<void> {
    const e = this.evento();
    if (!e) return;
    await e.prompt();
    await e.userChoice.catch(() => undefined);
    this.evento.set(null);
  }
  ocultar(): void { localStorage.setItem(OCULTO, '1'); this.oculto.set(true); }
  actualizar(): void { if (this.sw) this.sw.activateUpdate().finally(() => location.reload()); else location.reload(); }
}
