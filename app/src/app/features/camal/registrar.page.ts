import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { InsigniasService } from '../../core/insignias.service';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, hoyISO } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { CamalService, Proveedor } from './camal.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

@Component({
  selector: 'app-camal-registrar',
  imports: [FormsModule, RouterLink, AvatarComponent],
  templateUrl: './registrar.page.html',
  styleUrl: './registrar.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class RegistrarPage implements OnInit {
  private readonly avisos = inject(AvisosService);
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

  private readonly borrador = borrador('camal.registrar', {
    provId: this.provId,
    fecha: this.fecha,
    especial: this.especial,
    pesos: this.pesos,
    sinPeso: this.sinPeso,
  });

  async ngOnInit(): Promise<void> {
    try {
      const lista = await this.camal.proveedores(true);
      this.proveedores.set(lista);
      this.borrador.restaurar();
      if (!lista.some((x) => x.id === this.provId())) this.provId.set(lista[0]?.id ?? null);
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.');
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
    if (!p) return this.avisos.error('Elige un proveedor.');
    let pesos: (number | null)[];
    if (this.sinPeso()) {
      pesos = this.pesos().map(() => null);
    } else {
      pesos = this.pesos().map((v) => leerNumero(v));
      if (pesos.every((x) => x === null)) return this.avisos.error('Escribe los pesos o marca "Aún no tengo los pesos".');
      if (pesos.some((x) => x !== null && x <= 0)) return this.avisos.error('Los pesos deben ser mayores que cero.');
    }
    this.guardando.set(true);
    try {
      if (!(await this.confirmarRepetido(p, pesos.length))) return;
      await this.camal.registrarDia(this.fecha(), p.id, this.especial(), pesos);
      const faltan = pesos.filter((x) => x === null).length;
      this.avisos.ok(
        `Guardado: ${pesos.length} menudo${pesos.length > 1 ? 's' : ''} de ${p.nombre}` +
          (faltan ? ` (${faltan} sin peso, complétalos en Pesos).` : '.'),
      );
      this.pesos.set(['']);
      this.sinPeso.set(false);
      void this.insignias.refrescar(['sinPeso']);
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      this.guardando.set(false);
    }
  }

  private async confirmarRepetido(p: Proveedor, nuevos: number): Promise<boolean> {
    const previo = (await this.camal.dias(this.fecha(), this.fecha()))
      .find((d) => d.proveedor_id === p.id && d.especial === this.especial());
    if (!previo?.menudos.length) return true;
    return confirm(`Ya hay ${previo.menudos.length} menudos de ${p.nombre} el ${diaCorto(this.fecha())}. ¿Sumar ${nuevos} más?`);
  }

  irAPesos(): void {
    void this.router.navigate(['/camal/pesos']);
  }
}
