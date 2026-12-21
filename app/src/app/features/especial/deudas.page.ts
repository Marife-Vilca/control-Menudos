import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { leerNumero, soles } from '../../shared/numeros';
import { ClienteM, MercadoService, PagoCliente, Saldo } from '../mercado/mercado.service';

@Component({
  selector: 'app-especial-deudas',
  imports: [AvatarComponent],
  templateUrl: './deudas.page.html',
  styleUrls: ['../mercado/mercado.scss', './deudas.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class DeudasPage implements OnInit {
  private readonly api = inject(MercadoService);
  private readonly hoja = viewChild<ElementRef<HTMLElement>>('hoja');

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly clientes = signal<ClienteM[]>([]);
  readonly saldos = signal<Saldo[]>([]);
  readonly pagos = signal<PagoCliente[]>([]);
  readonly sel = signal<number | null>(null);
  readonly pagando = signal(false);
  readonly monto = signal('');
  readonly metodo = signal<'yape' | 'efectivo'>('efectivo');
  readonly error = signal<string | null>(null);
  readonly ok = signal<string | null>(null);
  readonly soles = soles;

  readonly lista = computed(() => {
    const mapa = new Map<number, Saldo[]>();
    for (const s of this.saldos()) if (s.cliente_id) mapa.set(s.cliente_id, [...(mapa.get(s.cliente_id) ?? []), s]);
    return [...mapa].map(([id, ss]) => ({
      c: this.clientes().find((x) => x.id === id), ss: ss.sort((a, b) => a.fecha.localeCompare(b.fecha)), debe: ss.reduce((a, s) => a + s.debe, 0),
    })).filter((x) => x.c).sort((a, b) => b.debe - a.debe);
  });
  readonly actual = computed(() => this.lista().find((x) => x.c!.id === this.sel()) ?? this.lista()[0] ?? null);
  readonly total = computed(() => this.lista().reduce((a, x) => a + x.debe, 0));
  readonly cobrado = computed(() => this.pagos().reduce((a, p) => a + p.monto, 0));

  sub(x: { ss: Saldo[] }): string {
    const n = x.ss.length;
    return `${n} día${n === 1 ? '' : 's'} · desde ${diaCorto(x.ss[0].fecha)}`;
  }
  diaCorto = diaCorto;
  val(e: Event): string { return (e.target as HTMLInputElement).value; }

  abrirPago(): void { this.monto.set(this.actual()?.debe.toFixed(2) ?? ''); this.pagando.set(!this.pagando()); }

  async pagar(): Promise<void> {
    const a = this.actual();
    const m = leerNumero(this.monto());
    if (!a || !m || m <= 0) return this.error.set('Escribe cuánto pagó.');
    this.error.set(null);
    try {
      let resto = m;
      for (const s of a.ss) {
        if (resto <= 0.004) break;
        const parte = Math.min(resto, s.debe);
        await this.api.registrarPago({ cliente_id: a.c!.id, venta_id: s.venta_id, fecha: this.hoy, monto: Math.round(parte * 100) / 100, metodo: this.metodo() });
        resto -= parte;
      }
      if (resto > 0.004) await this.api.registrarPago({ cliente_id: a.c!.id, venta_id: null, fecha: this.hoy, monto: Math.round(resto * 100) / 100, metodo: this.metodo() });
      this.ok.set(`Pago de ${soles(m)} anotado a ${a.c!.nombre}.`);
      this.pagando.set(false);
      await this.cargar();
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo anotar.'); }
  }

  async imagen(): Promise<void> {
    const el = this.hoja()?.nativeElement;
    if (el) await guardarComoImagen(el, `deuda-${this.actual()?.c?.nombre ?? ''}`).catch(() => this.error.set('No se pudo crear la imagen.'));
  }

  async ngOnInit(): Promise<void> { await this.cargar(); }
  private async cargar(): Promise<void> {
    try {
      const [c, s, p] = await Promise.all([this.api.clientes(), this.api.saldos(), this.api.pagosClientes(this.lunes, sumarDias(this.lunes, 6))]);
      this.clientes.set(c); this.saldos.set(s); this.pagos.set(p);
    } catch (e) { this.error.set(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
