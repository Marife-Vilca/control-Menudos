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
  readonly guardando = signal(false);
  readonly nuevoProv = signal(false);
  readonly nuevoTrab = signal(false);

  readonly editProvId = signal<number | null>(null);
  readonly editTrabId = signal<number | null>(null);
  readonly editTarifas = signal(false);

  prov = { nombre: '', precio: '', agua: '', lavador: '', color: COLORES[0].c };
  provEd = { nombre: '', precio: '', agua: '', lavador: '', color: COLORES[0].c, activo: true };

  trab = { nombre: '', camal: '', chacra: '' };
  trabEd = { nombre: '', camal: '', chacra: '' };

  tarifasEd = { mototaxi_por_menudo: '0.00', flete_por_viaje: '0.00', descarne_por_cabeza: '0.00' };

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

  // ---------- Proveedores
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

  editarProveedor(p: Proveedor): void {
    this.editProvId.set(p.id);
    this.provEd = {
      nombre: p.nombre,
      precio: p.precio_kg.toFixed(2),
      agua: p.agua_por_menudo.toFixed(2),
      lavador: p.tiene_lavador ? p.tarifa_lavador.toFixed(2) : '',
      color: p.color ?? COLORES[0].c,
      activo: p.activo,
    };
    this.error.set(null);
  }

  cancelarEdicionProveedor(): void {
    this.editProvId.set(null);
  }

  async guardarProveedor(p: Proveedor): Promise<void> {
    const nombre = this.provEd.nombre.trim();
    const precio = leerNumero(this.provEd.precio);
    const agua = leerNumero(this.provEd.agua) ?? 0;
    const lavador = leerNumero(this.provEd.lavador);
    if (!nombre) return this.error.set('Escribe el nombre del proveedor.');
    if (precio === null || precio < 0) return this.error.set('Escribe un precio por kilo válido.');
    if (agua < 0) return this.error.set('El costo del agua no puede ser negativo.');
    if (lavador !== null && lavador < 0) return this.error.set('La tarifa del lavador no puede ser negativa.');

    await this.hacer(async () => {
      await this.camal.actualizarProveedor(p.id, {
        nombre,
        color: this.provEd.color,
        precio_kg: precio,
        agua_por_menudo: agua,
        tiene_lavador: !!lavador && lavador > 0,
        tarifa_lavador: lavador ?? 0,
        activo: this.provEd.activo,
      });
      this.editProvId.set(null);
    }, `${nombre}: cambios guardados.`);
  }

  // ---------- Trabajadores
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

  editarTrabajador(t: Trabajador): void {
    this.editTrabId.set(t.id);
    this.trabEd = {
      nombre: t.nombre,
      camal: t.tarifa_camal.toFixed(2),
      chacra: t.tarifa_chacra.toFixed(2),
    };
    this.error.set(null);
  }

  cancelarEdicionTrabajador(): void {
    this.editTrabId.set(null);
  }

  async guardarTrabajador(t: Trabajador): Promise<void> {
    const nombre = this.trabEd.nombre.trim();
    const camal = leerNumero(this.trabEd.camal);
    const chacra = leerNumero(this.trabEd.chacra);
    if (!nombre) return this.error.set('Escribe el nombre del trabajador.');
    if (camal === null || camal < 0 || chacra === null || chacra < 0) {
      return this.error.set('Escribe tarifas válidas.');
    }
    await this.hacer(async () => {
      await this.camal.actualizarTrabajador(t.id, { nombre, tarifa_camal: camal, tarifa_chacra: chacra });
      this.editTrabId.set(null);
    }, `${nombre}: cambios guardados.`);
  }

  // ---------- Tarifas fijas
  editarTarifasAbrir(): void {
    const t = this.tarifas();
    this.tarifasEd = {
      mototaxi_por_menudo: t.mototaxi_por_menudo.toFixed(2),
      flete_por_viaje: t.flete_por_viaje.toFixed(2),
      descarne_por_cabeza: t.descarne_por_cabeza.toFixed(2),
    };
    this.editTarifas.set(true);
    this.error.set(null);
  }

  async guardarTarifas(): Promise<void> {
    const claves: ClaveTarifa[] = ['mototaxi_por_menudo', 'flete_por_viaje', 'descarne_por_cabeza'];
    const nuevos: Record<ClaveTarifa, number> = { mototaxi_por_menudo: 0, flete_por_viaje: 0, descarne_por_cabeza: 0 };
    for (const k of claves) {
      const n = leerNumero(this.tarifasEd[k]);
      if (n === null || n < 0) return this.error.set('Revisa las tarifas: no pueden estar vacías ni ser negativas.');
      nuevos[k] = n;
    }
    await this.hacer(async () => {
      for (const k of claves) {
        if (nuevos[k] !== this.tarifas()[k]) {
          await this.camal.guardarTarifa(k, nuevos[k]);
        }
      }
      this.editTarifas.set(false);
    }, 'Tarifas guardadas.');
  }

  private async hacer(accion: () => Promise<void>, ok: string): Promise<void> {
    this.error.set(null);
    this.guardando.set(true);
    try {
      await accion();
      this.guardado.set(ok);
      setTimeout(() => this.guardado.set(null), 2500);
      await this.cargar();
    } catch (e) {
      this.mostrarError(e);
    } finally {
      this.guardando.set(false);
    }
  }

  private mostrarError(e: unknown): void {
    this.error.set(e instanceof Error ? e.message : 'Algo salió mal.');
  }
}
