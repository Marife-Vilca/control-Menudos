import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { ddmm, diaCorto, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { leerNumero, plano, soles } from '../../shared/numeros';
import { CamalService, Cliente, Producto, VentaCamal } from './camal.service';

interface Linea { producto: Producto; monto: string }

@Component({
  selector: 'app-camal-ventas',
  imports: [FormsModule, AvatarComponent],
  templateUrl: './ventas.page.html',
  styleUrl: './ventas.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class VentasPage implements OnInit {
  private readonly camal = inject(CamalService);
  protected readonly auth = inject(AuthService);

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly clientes = signal<Cliente[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly ventas = signal<VentaCamal[]>([]);
  readonly clienteId = signal<number | null>(null);
  readonly lineas = signal<Linea[]>([]);
  readonly nuevoCli = signal(false);
  readonly error = signal<string | null>(null);
  readonly listo = signal<string | null>(null);
  readonly enviando = signal(false);
  nombreNuevo = '';

  readonly soles = soles;
  readonly plano = plano;
  readonly diaCorto = diaCorto;
  readonly hoyTxt = ddmm(this.hoy);

  readonly cliente = computed(() => this.clientes().find((c) => c.id === this.clienteId()) ?? null);
  readonly total = computed(() => this.lineas().reduce((a, l) => a + (leerNumero(l.monto) ?? 0), 0));
  readonly kpis = computed(() => {
    const v = this.ventas();
    const vendido = v.reduce((a, x) => a + x.total, 0);
    const cobrado = v.filter((x) => x.cobrado).reduce((a, x) => a + x.total, 0);
    const esperando = v.filter((x) => !x.cobrado);
    return { vendido, esperando: esperando.reduce((a, x) => a + x.total, 0), nEsperando: esperando.length, cobrado };
  });

  async ngOnInit(): Promise<void> {
    try {
      const [c, p] = await Promise.all([this.camal.clientes(), this.camal.productos()]);
      this.clientes.set(c);
      this.productos.set(p);
      if (c.length) this.clienteId.set(c[0].id);
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    }
  }

  agregar(p: Producto): void {
    this.lineas.set([...this.lineas(), { producto: p, monto: '' }]);
  }

  ponerMonto(i: number, v: string): void {
    const arr = this.lineas().slice();
    arr[i] = { ...arr[i], monto: v };
    this.lineas.set(arr);
  }

  quitar(i: number): void {
    this.lineas.set(this.lineas().filter((_, j) => j !== i));
  }

  async crearCliente(): Promise<void> {
    const n = this.nombreNuevo.trim();
    if (!n) return;
    try {
      const c = await this.camal.crearCliente(n);
      this.clientes.set([...this.clientes(), c].sort((a, b) => a.nombre.localeCompare(b.nombre)));
      this.clienteId.set(c.id);
      this.nombreNuevo = '';
      this.nuevoCli.set(false);
    } catch (e) {
      this.mostrar(e);
    }
  }

  async enviar(): Promise<void> {
    const c = this.cliente();
    if (!c) return this.error.set('Elige el cliente.');
    const lineas = this.lineas().map((l) => ({ producto_id: l.producto.id, monto: leerNumero(l.monto) ?? 0 })).filter((l) => l.monto > 0);
    if (!lineas.length) return this.error.set('Agrega productos con su monto.');
    this.enviando.set(true);
    this.error.set(null);
    try {
      await this.camal.crearVentaCamal(this.hoy, c.id, lineas);
      this.listo.set(`Cuenta de ${c.nombre} enviada a Especial.`);
      this.lineas.set([]);
      await this.cargarVentas();
    } catch (e) {
      this.mostrar(e);
    } finally {
      this.enviando.set(false);
    }
  }

  private async cargarVentas(): Promise<void> {
    this.ventas.set(await this.camal.ventasCamal(this.lunes, sumarDias(this.lunes, 6)));
  }

  private mostrar(e: unknown): void {
    this.error.set(e instanceof Error ? e.message : 'Algo salió mal.');
  }
}
