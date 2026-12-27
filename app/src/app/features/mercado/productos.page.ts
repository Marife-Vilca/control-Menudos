import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { leerNumero, soles } from '../../shared/numeros';
import { Producto } from '../camal/camal.service';
import { ClienteM, MercadoService, PrecioEspecial } from './mercado.service';
import { AvisosService } from '../../core/avisos.service';

type ProductoM = Producto & { muestra_kilos: boolean };

@Component({
  selector: 'app-mercado-productos',
  imports: [FormsModule, AvatarComponent],
  templateUrl: './productos.page.html',
  styleUrls: ['./mercado.scss', './productos.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class ProductosPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(MercadoService);

  readonly productos = signal<ProductoM[]>([]);
  readonly clientes = signal<ClienteM[]>([]);
  readonly especiales = signal<PrecioEspecial[]>([]);
  readonly nuevo = signal(false);
  readonly partes = [{ n: 1, txt: 'Entero' }, { n: 2, txt: '½' }, { n: 3, txt: '⅓' }];
  readonly soles = soles;
  nombreNuevo = '';
  esp = { cliente: null as number | null, producto: null as number | null, precio: '' };

  async ngOnInit(): Promise<void> { await this.cargar(); }

  unidad(p: Producto): string { return p.cobra_por === 'kilo' ? 'por kilo' : p.cobra_por === 'unidad' ? 'por unidad' : 'monto libre'; }
  nombreCliente(id: number): string { return this.clientes().find((c) => c.id === id)?.nombre ?? ''; }
  colorCliente(id: number): string | null { return this.clientes().find((c) => c.id === id)?.color ?? null; }
  nombreProducto(id: number): string { return this.productos().find((p) => p.id === id)?.nombre ?? ''; }

  async cambiar(p: ProductoM, cambios: Partial<ProductoM>): Promise<void> {
    this.productos.set(this.productos().map((x) => (x.id === p.id ? { ...x, ...cambios } : x)));
    try { await this.api.actualizarProducto(p.id, cambios); } catch (e) { this.mostrar(e); await this.cargar(); }
  }
  piezas(p: ProductoM, d: number): Promise<void> { return this.cambiar(p, { piezas_por_menudo: Math.max(1, p.piezas_por_menudo + d) }); }
  precio(p: ProductoM, v: string): Promise<void> | void {
    const n = leerNumero(v) ?? 0;
    if (n >= 0 && n !== p.precio_base) return this.cambiar(p, { precio_base: n });
  }

  async crear(): Promise<void> {
    const n = this.nombreNuevo.trim();
    if (!n) return;
    try {
      await this.api.crearProducto(n, this.productos().length + 1);
      this.nombreNuevo = '';
      this.nuevo.set(false);
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  async guardarEspecial(): Promise<void> {
    const precio = leerNumero(this.esp.precio);
    if (!this.esp.cliente || !this.esp.producto || precio === null) return this.avisos.error('Elige casera, producto y precio.');
    try {
      await this.api.guardarPrecioEspecial({ cliente_id: this.esp.cliente, producto_id: this.esp.producto, precio });
      this.esp.precio = '';
      await this.cargar();
    } catch (e) { this.mostrar(e); }
  }

  async quitarEspecial(e: PrecioEspecial): Promise<void> {
    try { await this.api.borrarPrecioEspecial(e.cliente_id, e.producto_id); await this.cargar(); } catch (er) { this.mostrar(er); }
  }

  private async cargar(): Promise<void> {
    try {
      const [p, c, e] = await Promise.all([this.api.productos(), this.api.clientes(), this.api.preciosEspeciales()]);
      this.productos.set(p as ProductoM[]);
      this.clientes.set(c.filter((x) => x.activo));
      this.especiales.set(e);
      if (!this.esp.cliente && this.clientes().length) this.esp.cliente = this.clientes()[0].id;
      if (!this.esp.producto && p.length) this.esp.producto = p[0].id;
    } catch (er) { this.mostrar(er); }
  }
  private mostrar(e: unknown): void { this.avisos.error(e instanceof Error ? e.message : 'Algo salió mal.'); }
}
