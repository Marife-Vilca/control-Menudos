import { Component, OnInit, inject, signal } from '@angular/core';
import { InsigniasService } from '../../core/insignias.service';
import { diaLargo } from '../../shared/fechas';
import { leerNumero } from '../../shared/numeros';
import { CamalService, DiaCamal } from './camal.service';

@Component({
  selector: 'app-camal-pesos',
  templateUrl: './pesos.page.html',
  styleUrl: './pesos.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class PesosPage implements OnInit {
  private readonly camal = inject(CamalService);
  private readonly insignias = inject(InsigniasService);

  readonly dias = signal<DiaCamal[]>([]);
  readonly conteo = signal({ conPeso: 0, sinPeso: 0 });
  readonly abierto = signal<number | null>(null);
  readonly error = signal<string | null>(null);
  readonly listo = signal<string | null>(null);
  readonly cargando = signal(true);
  private valores: Record<number, string> = {};

  readonly diaLargo = diaLargo;

  async ngOnInit(): Promise<void> {
    await this.cargar();
  }

  sinPeso(d: DiaCamal) {
    return d.menudos.filter((m) => m.peso_kg === null);
  }

  precio(d: DiaCamal): string {
    return (
      `S/ ${d.precio_kg.toFixed(2)}/kg · ` +
      (d.agua_por_menudo ? `agua S/ ${d.agua_por_menudo.toFixed(2)} c/u` : 'sin agua') +
      (d.tiene_lavador ? ` · lavador S/ ${d.tarifa_lavador.toFixed(2)} c/u` : '')
    );
  }

  alternar(d: DiaCamal): void {
    this.valores = {};
    this.abierto.set(this.abierto() === d.id ? null : d.id);
  }

  poner(id: number, valor: string): void {
    this.valores[id] = valor;
  }

  async guardar(d: DiaCamal): Promise<void> {
    const pesos: { id: number; peso_kg: number }[] = [];
    for (const m of this.sinPeso(d)) {
      const n = leerNumero(this.valores[m.id] ?? '');
      if (n === null) continue;
      if (n <= 0) return this.error.set('Los pesos deben ser mayores que cero.');
      pesos.push({ id: m.id, peso_kg: n });
    }
    if (!pesos.length) return this.error.set('Escribe al menos un peso.');
    this.error.set(null);
    try {
      await this.camal.guardarPesos(pesos);
      this.listo.set(`${pesos.length} peso${pesos.length > 1 ? 's' : ''} guardado${pesos.length > 1 ? 's' : ''} de ${d.proveedores?.nombre}.`);
      this.abierto.set(null);
      this.valores = {};
      await this.cargar();
      void this.insignias.refrescar(['sinPeso']);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
  }

  private async cargar(): Promise<void> {
    try {
      const [dias, conteo] = await Promise.all([this.camal.diasSinPeso(), this.camal.contarMenudos()]);
      this.dias.set(dias);
      this.conteo.set(conteo);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo cargar.');
    } finally {
      this.cargando.set(false);
    }
  }
}
