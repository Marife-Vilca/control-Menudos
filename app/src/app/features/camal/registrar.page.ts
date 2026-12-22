import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InsigniasService } from '../../core/insignias.service';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, hoyISO } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { CamalService, Proveedor } from './camal.service';

@Component({
  selector: 'app-camal-registrar',
  imports: [FormsModule, RouterLink, AvatarComponent],
  templateUrl: './registrar.page.html',
  styleUrl: './registrar.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class RegistrarPage implements OnInit {
  private readonly camal = inject(CamalService);
  private readonly router = inject(Router);
  private readonly insignias = inject(InsigniasService);

  readonly proveedores = signal<Proveedor[]>([]);
  readonly provId = signal<number | null>(null);
  readonly fecha = signal(hoyISO());
  readonly especial = signal(false);
  readonly pesos = signal<string[]>(['']);
  readonly sinPeso = signal(false);
  readonly guardando = signal(false);
  readonly error = signal<string | null>(null);
  readonly listo = signal<string | null>(null);

  readonly prov = computed(() => this.proveedores().find((p) => p.id === this.provId()) ?? null);
  readonly cantidad = computed(() => this.pesos().length);
  readonly kg = computed(() => (this.sinPeso() ? 0 : this.pesos().reduce((a, v) => a + (leerNumero(v) ?? 0), 0)));
  readonly resumen = computed(() => {
    const p = this.prov();
    const n = this.cantidad();
    if (!p) return null;
    const menudos = this.kg() * p.precio_kg;
    const agua = n * p.agua_por_menudo;
    const lavador = p.tiene_lavador ? n * p.tarifa_lavador : 0;
    return { menudos, agua, lavador, total: menudos + agua + lavador };
  });
  readonly fechaTxt = computed(() => diaCorto(this.fecha()));

  readonly soles = soles;

  async ngOnInit(): Promise<void> {
    try {
      const lista = await this.camal.proveedores(true);
      this.proveedores.set(lista);
      if (lista.length) this.provId.set(lista[0].id);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }

  detalle(p: Proveedor): string {
    return `S/ ${p.precio_kg.toFixed(2)}/kg${p.agua_por_menudo ? ' · agua ' + p.agua_por_menudo : ''}${p.tiene_lavador ? ' · lavador' : ''}`;
  }

  cambiarCantidad(delta: number): void {
    const n = Math.max(1, this.cantidad() + delta);
    const arr = this.pesos().slice(0, n);
    while (arr.length < n) arr.push('');
    this.pesos.set(arr);
  }

  ponerPeso(i: number, valor: string): void {
    const arr = this.pesos().slice();
    arr[i] = valor;
    this.pesos.set(arr);
  }

  async guardar(): Promise<void> {
    const p = this.prov();
    if (!p) return this.error.set('Elige un proveedor.');
    let pesos: (number | null)[];
    if (this.sinPeso()) {
      pesos = this.pesos().map(() => null);
    } else {
      pesos = this.pesos().map((v) => leerNumero(v));
      if (pesos.some((x) => x !== null && x <= 0)) return this.error.set('Los pesos deben ser mayores que cero.');
    }
    this.guardando.set(true);
    this.error.set(null);
    try {
      await this.camal.registrarDia(this.fecha(), p.id, this.especial(), pesos);
      const faltan = pesos.filter((x) => x === null).length;
      this.listo.set(
        `Guardado: ${pesos.length} menudo${pesos.length > 1 ? 's' : ''} de ${p.nombre}` +
          (faltan ? ` (${faltan} sin peso, complétalos en Pesos).` : '.'),
      );
      this.pesos.set(['']);
      this.sinPeso.set(false);
      void this.insignias.refrescar(['sinPeso']);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      this.guardando.set(false);
    }
  }

  irAPesos(): void {
    void this.router.navigate(['/camal/pesos']);
  }
}
