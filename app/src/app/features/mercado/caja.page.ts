import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { diaCorto, diaLargo, hoyISO } from '../../shared/fechas';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { Caja, MercadoService } from './mercado.service';

@Component({
  selector: 'app-mercado-caja',
  imports: [RouterLink],
  templateUrl: './caja.page.html',
  styleUrls: ['./mercado.scss', './caja.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class CajaPage implements OnInit {
  private readonly api = inject(MercadoService);

  readonly hoy = hoyISO();
  readonly fechaTxt = diaLargo(this.hoy);
  readonly caja = signal<Caja | null>(null);
  readonly anterior = signal<Caja | null>(null);
  readonly inicio = signal('');
  readonly editarInicio = signal(true);
  readonly contado = signal('');
  readonly deja = signal('');
  readonly movs = signal<{ txt: string; monto: number }[]>([]);
  readonly error = signal<string | null>(null);
  readonly ok = signal<string | null>(null);
  readonly soles = soles;
  readonly diaCorto = diaCorto;

  readonly sencillo = computed(() => leerNumero(this.inicio()) ?? 0);
  readonly deberia = computed(() => this.sencillo() + this.movs().reduce((a, m) => a + m.monto, 0));
  readonly diferencia = computed(() => (leerNumero(this.contado()) ?? 0) - this.deberia());
  readonly llevaCasa = computed(() => Math.max(0, (leerNumero(this.contado()) ?? 0) - (leerNumero(this.deja()) ?? 0)));
  readonly resTxt = computed(() => {
    if (this.contado() === '') return 'Escribe cuánto contaste.';
    const d = this.diferencia();
    if (Math.abs(d) < 0.005) return '✓ Cuadra exacto.';
    return d > 0 ? `Sobran ${soles(d)}.` : `Faltan ${soles(-d)}.`;
  });

  async ngOnInit(): Promise<void> {
    try {
      const [c, a, ventas, pagos, gastos, compras, pagosProv] = await Promise.all([
        this.api.caja(this.hoy), this.api.cajaAnterior(this.hoy),
        this.api.ventas(this.hoy, this.hoy, { origen: 'mercado' }), this.api.pagosClientes(this.hoy, this.hoy),
        this.api.gastos(this.hoy, this.hoy), this.api.compras(this.hoy, this.hoy), this.api.pagosProveedores(this.hoy, this.hoy),
      ]);
      this.caja.set(c);
      this.anterior.set(a);
      if (c) {
        this.inicio.set(c.sencillo_inicial.toFixed(2));
        this.editarInicio.set(false);
        if (c.contado !== null) this.contado.set(c.contado.toFixed(2));
        if (c.sencillo_manana !== null) this.deja.set(c.sencillo_manana.toFixed(2));
      } else if (a?.sencillo_manana) {
        this.inicio.set(a.sencillo_manana.toFixed(2));
      }
      const ef = (m: string) => m === 'efectivo';
      const menor = ventas.filter((v) => v.tipo === 'menor' && ef(v.metodo)).reduce((s, v) => s + v.pagado, 0);
      const mayor = ventas.filter((v) => v.tipo === 'mayor' && ef(v.metodo)).reduce((s, v) => s + v.pagado, 0);
      const cobros = pagos.filter((p) => ef(p.metodo)).reduce((s, p) => s + p.monto, 0);
      const gas = gastos.reduce((s, g) => s + g.monto, 0);
      const comp = compras.filter((c2) => ef(c2.metodo)).reduce((s, c2) => s + c2.pagado, 0) + pagosProv.filter((p) => ef(p.metodo)).reduce((s, p) => s + p.monto, 0);
      this.movs.set([
        { txt: 'Ventas por menor (efectivo)', monto: menor },
        { txt: 'Ventas por mayor (efectivo)', monto: mayor },
        { txt: 'Cobros de deudas (efectivo)', monto: cobros },
        { txt: 'Gastos', monto: -gas },
        { txt: 'Pagos a proveedores (efectivo)', monto: -comp },
      ].filter((m) => Math.abs(m.monto) > 0.004));
    } catch (e) { this.mostrar(e); }
  }

  val(e: Event): string { return (e.target as HTMLInputElement).value; }
  firma(n: number): string { return (n < 0 ? '− ' : '+ ') + soles(Math.abs(n)); }

  async guardarInicio(): Promise<void> {
    await this.guardar({ sencillo_inicial: this.sencillo() }, 'Sencillo guardado.');
    this.editarInicio.set(false);
  }

  cerrar(): Promise<void> {
    if (this.contado() === '') return Promise.resolve(this.error.set('Cuenta la plata primero.'));
    return this.guardar({
      sencillo_inicial: this.sencillo(), contado: leerNumero(this.contado()), sencillo_manana: leerNumero(this.deja()) ?? 0,
      se_llevo_a_casa: this.llevaCasa(), nota: this.resTxt(),
    }, 'Día cerrado. Especial lo verá en su revisión.');
  }

  private async guardar(cambios: Partial<Caja>, msg: string): Promise<void> {
    this.error.set(null);
    try {
      const actual = this.caja();
      await this.api.guardarCaja({
        id: actual?.id, fecha: this.hoy, sencillo_inicial: actual?.sencillo_inicial ?? 0, contado: actual?.contado ?? null,
        sencillo_manana: actual?.sencillo_manana ?? null, se_llevo_a_casa: actual?.se_llevo_a_casa ?? null, nota: actual?.nota ?? null, ...cambios,
      });
      this.caja.set(await this.api.caja(this.hoy));
      this.ok.set(msg);
    } catch (e) { this.mostrar(e); }
  }
  private mostrar(e: unknown): void { this.error.set(e instanceof Error ? e.message : 'Algo salió mal.'); }
  readonly plano = plano;
}
