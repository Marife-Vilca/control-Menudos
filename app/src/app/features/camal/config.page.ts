import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { leerNumero, soles } from '../../shared/numeros';
import { CamalService, ClaveTarifa, Proveedor, Tarifas, Trabajador } from './camal.service';

const COLORES = [
  { c: '#2BB3A6', n: 'turquesa' }, { c: '#D9619F', n: 'rosa' }, { c: '#D8A928', n: 'mostaza' },
  { c: '#9B7FE6', n: 'lila' }, { c: '#4FB3E8', n: 'celeste' }, { c: '#B08463', n: 'café' },
];

@Component({
  selector: 'app-camal-config',
  imports: [FormsModule, AvatarComponent],
  templateUrl: './config.page.html',
  styleUrl: './config.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class ConfigPage implements OnInit {
  private readonly camal = inject(CamalService);

  readonly colores = COLORES;
  readonly proveedores = signal<Proveedor[]>([]);
  readonly trabajadores = signal<Trabajador[]>([]);
  readonly tarifas = signal<Tarifas>({ mototaxi_por_menudo: 0, flete_por_viaje: 0, descarne_por_cabeza: 0 });
  readonly error = signal<string | null>(null);
  readonly guardado = signal<string | null>(null);
  readonly nuevoProv = signal(false);
  readonly nuevoTrab = signal(false);

  prov = { nombre: '', precio: '', agua: '', lavador: '', color: COLORES[0].c };
  trab = { nombre: '', camal: '', chacra: '' };

  readonly soles = soles;

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  async cargar(): Promise<void> {
    try {
      const [p, t, tar] = await Promise.all([this.camal.proveedores(), this.camal.trabajadores(), this.camal.tarifas()]);
      this.proveedores.set(p);
      this.trabajadores.set(t);
      this.tarifas.set(tar);
    } catch (e) {
      this.mostrarError(e);
    }
  }

  async crearProveedor(): Promise<void> {
    const nombre = this.prov.nombre.trim();
    const precio = leerNumero(this.prov.precio);
    const agua = leerNumero(this.prov.agua) ?? 0;
    const lavador = leerNumero(this.prov.lavador);
    if (!nombre) return this.error.set('Escribe el nombre del proveedor.');
    if (precio === null || precio < 0) return this.error.set('Escribe el precio por kilo.');
    await this.hacer(async () => {
      await this.camal.crearProveedor({
        nombre, color: this.prov.color, precio_kg: precio, agua_por_menudo: agua,
        tiene_lavador: !!lavador && lavador > 0, tarifa_lavador: lavador ?? 0,
      });
      this.prov = { nombre: '', precio: '', agua: '', lavador: '', color: COLORES[0].c };
      this.nuevoProv.set(false);
    }, 'Proveedor guardado.');
  }

  async cambiarProveedor(p: Proveedor, campo: 'precio_kg' | 'agua_por_menudo' | 'tarifa_lavador', valor: string): Promise<void> {
    const n = leerNumero(valor);
    if (n === null || n < 0 || n === p[campo]) return;
    const cambios: Partial<Proveedor> = { [campo]: n };
    if (campo === 'tarifa_lavador') cambios.tiene_lavador = n > 0;
    await this.hacer(() => this.camal.actualizarProveedor(p.id, cambios), `${p.nombre}: precio guardado.`);
  }

  async alternarActivoProveedor(p: Proveedor): Promise<void> {
    await this.hacer(() => this.camal.actualizarProveedor(p.id, { activo: !p.activo }), p.activo ? `${p.nombre} desactivado.` : `${p.nombre} activado.`);
  }

  async crearTrabajador(): Promise<void> {
    const nombre = this.trab.nombre.trim();
    if (!nombre) return this.error.set('Escribe el nombre del trabajador.');
    await this.hacer(async () => {
      await this.camal.crearTrabajador({
        nombre, tarifa_camal: leerNumero(this.trab.camal) ?? 0, tarifa_chacra: leerNumero(this.trab.chacra) ?? 0,
      });
      this.trab = { nombre: '', camal: '', chacra: '' };
      this.nuevoTrab.set(false);
    }, 'Trabajador guardado.');
  }

  async cambiarTrabajador(t: Trabajador, campo: 'tarifa_camal' | 'tarifa_chacra', valor: string): Promise<void> {
    const n = leerNumero(valor);
    if (n === null || n < 0 || n === t[campo]) return;
    await this.hacer(() => this.camal.actualizarTrabajador(t.id, { [campo]: n }), `${t.nombre}: tarifa guardada.`);
  }

  async cambiarTarifa(clave: ClaveTarifa, valor: string): Promise<void> {
    const n = leerNumero(valor);
    if (n === null || n < 0 || n === this.tarifas()[clave]) return;
    await this.hacer(() => this.camal.guardarTarifa(clave, n), 'Tarifa guardada.');
  }

  private async hacer(accion: () => Promise<void>, ok: string): Promise<void> {
    this.error.set(null);
    try {
      await accion();
      this.guardado.set(ok);
      setTimeout(() => this.guardado.set(null), 2500);
      await this.cargar();
    } catch (e) {
      this.mostrarError(e);
    }
  }

  private mostrarError(e: unknown): void {
    this.error.set(e instanceof Error ? e.message : 'Algo salió mal.');
  }
}
