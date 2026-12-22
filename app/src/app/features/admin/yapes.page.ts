import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { diaCorto, hoyISO, sumarDias } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { ClienteM, MercadoService } from '../mercado/mercado.service';
import { EspecialService, NotificacionYape } from '../especial/especial.service';

/** Yapes que llegaron al celular de Especial y no se supo de quién eran. */
@Component({
  selector: 'app-admin-yapes',
  templateUrl: './yapes.page.html',
  styleUrls: ['../mercado/mercado.scss', './admin.scss', './yapes.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class AdminYapesPage implements OnInit {
  private readonly api = inject(EspecialService);
  private readonly mercado = inject(MercadoService);

  readonly notifs = signal<NotificacionYape[]>([]);
  readonly clientes = signal<ClienteM[]>([]);
  readonly error = signal<string | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly cargando = signal(true);
  readonly soles = soles;

  readonly sinDueno = computed(() => this.notifs().filter((n) => n.estado === 'nueva' && !n.cliente_id));
  readonly sinVenta = computed(() => this.notifs().filter((n) => n.estado === 'nueva' && n.cliente_id));
  readonly unidos = computed(() => this.notifs().filter((n) => n.estado === 'unida').slice(0, 15));

  nombre(id: number | null): string { return this.clientes().find((c) => c.id === id)?.nombre ?? ''; }
  cuando(n: NotificacionYape): string {
    return `${diaCorto(n.recibido_en.slice(0, 10))} · ${new Date(n.recibido_en).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}`;
  }

  async ngOnInit(): Promise<void> { await this.cargar(); }

  async esDe(n: NotificacionYape, v: string): Promise<void> {
    if (!v) return;
    this.error.set(null);
    try {
      await this.api.asignarNotificacion(n.id, Number(v));
      this.aviso.set(`Listo. La próxima vez reconozco a "${n.nombre_yape}" solo.`);
      await this.cargar();
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo guardar.'); }
  }

  async ignorar(n: NotificacionYape): Promise<void> {
    try { await this.api.ignorarNotificacion(n.id); await this.cargar(); }
    catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo guardar.'); }
  }

  private async cargar(): Promise<void> {
    try {
      const [n, c] = await Promise.all([this.api.notificaciones(`${sumarDias(hoyISO(), -30)}T00:00:00`), this.mercado.clientes()]);
      this.notifs.set(n); this.clientes.set(c.filter((x) => x.activo));
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo cargar.'); }
    finally { this.cargando.set(false); }
  }
}
