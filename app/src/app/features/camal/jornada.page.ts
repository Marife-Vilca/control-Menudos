import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { diaLargo, hoyISO } from '../../shared/fechas';
import { leerNumero, soles } from '../../shared/numeros';
import { CamalService, DiaCamal, GastoCamal, Jornada, Tarifas, Trabajador } from './camal.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

interface FilaLavador {
  trabajador: Trabajador;
  tipo: 'camal' | 'chacra';
  menudos: number;
}

@Component({
  selector: 'app-camal-jornada',
  imports: [RouterLink],
  templateUrl: './jornada.page.html',
  styleUrl: './jornada.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class JornadaPage implements OnInit, OnDestroy {
  private readonly avisos = inject(AvisosService);
  private readonly camal = inject(CamalService);

  readonly fecha = signal(hoyISO());
  readonly especial = signal(false);
  readonly filas = signal<FilaLavador[]>([]);
  readonly dias = signal<DiaCamal[]>([]);
  readonly gastos = signal<GastoCamal[]>([]);
  readonly tarifas = signal<Tarifas>({ mototaxi_por_menudo: 0, flete_por_viaje: 0, descarne_por_cabeza: 0 });
  /** Cabezas descarnadas: las escribe la usuaria, no se calculan de los menudos. */
  readonly cabezas = signal('');
  readonly guardandoDescarne = signal(false);
  private pendientes = new Map<number, ReturnType<typeof setTimeout>>();

  readonly soles = soles;
  readonly fechaTxt = computed(() => diaLargo(this.fecha()));

  /** Lavadores propios de los proveedores (se suman a su cuenta). */
  readonly deProveedor = computed(() =>
    this.dias()
      .filter((d) => d.tiene_lavador && d.menudos.length)
      .map((d) => ({ nombre: d.proveedores?.nombre ?? '', menudos: d.menudos.length, tarifa: d.tarifa_lavador })),
  );
  readonly menudosDia = computed(() => this.dias().reduce((a, d) => a + d.menudos.length, 0));
  readonly totalMenudos = computed(
    () => this.filas().reduce((a, f) => a + f.menudos, 0) + this.deProveedor().reduce((a, p) => a + p.menudos, 0),
  );
  readonly totalLavado = computed(() => this.filas().reduce((a, f) => a + f.menudos * this.tarifa(f), 0));

  readonly lineasGasto = computed(() => {
    const t = this.tarifas();
    const n = this.menudosDia();
    const pagado = (tipo: GastoCamal['tipo']) => !!this.gasto(tipo)?.pagado;
    return [
      { tipo: 'movilidad' as const, nombre: 'Mototaxi', icono: 'M', formula: `${n} menudos × ${soles(t.mototaxi_por_menudo)}`,
        cantidad: n, tarifa: t.mototaxi_por_menudo, monto: n * t.mototaxi_por_menudo, pagado: pagado('movilidad') },
      { tipo: 'flete' as const, nombre: 'Flete al mercado', icono: 'F', formula: `${n ? 1 : 0} viaje × ${soles(t.flete_por_viaje)}`,
        cantidad: n ? 1 : 0, tarifa: t.flete_por_viaje, monto: n ? t.flete_por_viaje : 0, pagado: pagado('flete') },
    ];
  });
  readonly movilidad = computed(() => this.lineasGasto().reduce((a, l) => a + l.monto, 0));

  /** Lo escrito en la casilla: entero de 0 en adelante, o null si no es válido. */
  readonly cabezasNum = computed(() => {
    const n = leerNumero(this.cabezas());
    return n !== null && Number.isInteger(n) && n >= 0 ? n : null;
  });
  readonly descarneGuardado = computed(() => this.gasto('descarne'));
  readonly descarne = computed(() => this.descarneGuardado()?.monto ?? 0);
  readonly descarnePendiente = computed(() => {
    const n = this.cabezasNum();
    return n !== null && n !== this.descarneGuardado()?.cantidad;
  });

  private readonly borrador = borrador('camal.jornada', {
    fecha: this.fecha,
    especial: this.especial,
  });

  async ngOnInit(): Promise<void> {
    this.borrador.restaurar();
    await this.cargar();
  }

  ngOnDestroy(): void {
    for (const [, t] of this.pendientes) clearTimeout(t);
    void this.guardarTodo();
  }

  tarifa(f: FilaLavador): number {
    return f.tipo === 'camal' ? f.trabajador.tarifa_camal : f.trabajador.tarifa_chacra;
  }

  async cambiarDia(especial: boolean): Promise<void> {
    await this.guardarTodo();
    this.especial.set(especial);
    await this.cargar();
  }

  async cambiarFecha(valor: string): Promise<void> {
    if (!valor) return;
    await this.guardarTodo();
    this.fecha.set(valor);
    await this.cargar();
  }

  cambiar(f: FilaLavador, patch: Partial<FilaLavador>): void {
    const nueva = { ...f, ...patch, menudos: Math.max(0, patch.menudos ?? f.menudos) };
    this.filas.set(this.filas().map((x) => (x.trabajador.id === f.trabajador.id ? nueva : x)));
    // Se guarda solo, un momento después del último toque.
    const id = f.trabajador.id;
    clearTimeout(this.pendientes.get(id));
    this.pendientes.set(id, setTimeout(() => void this.guardarFila(id), 700));
  }

  async marcarPagado(tipo: GastoCamal['tipo']): Promise<void> {
    const linea = this.lineasGasto().find((l) => l.tipo === tipo)!;
    const existente = this.gastos().find((g) => g.tipo === tipo);
    try {
      await this.camal.guardarGasto({
        id: existente?.id, fecha: this.fecha(), especial: this.especial(), tipo,
        cantidad: linea.cantidad, tarifa: linea.tarifa, monto: linea.monto, pagado: !linea.pagado,
      });
      this.gastos.set(await this.camal.gastos(this.fecha(), this.fecha(), this.especial()));
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
  }

  async guardarDescarne(): Promise<void> {
    const cantidad = this.cabezasNum();
    if (cantidad === null) {
      this.avisos.error('Escribe cuántas cabezas se descarnaron (número entero).');
      return;
    }
    const tarifa = this.tarifas().descarne_por_cabeza;
    this.guardandoDescarne.set(true);
    try {
      await this.camal.guardarGasto({
        id: this.descarneGuardado()?.id, fecha: this.fecha(), especial: this.especial(), tipo: 'descarne',
        cantidad, tarifa, monto: cantidad * tarifa, pagado: false,
      });
      this.gastos.set(await this.camal.gastos(this.fecha(), this.fecha(), this.especial()));
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      this.guardandoDescarne.set(false);
    }
  }

  private gasto(tipo: GastoCamal['tipo']): GastoCamal | undefined {
    return this.gastos().find((g) => g.tipo === tipo);
  }

  private async guardarFila(id: number): Promise<void> {
    this.pendientes.delete(id);
    const f = this.filas().find((x) => x.trabajador.id === id);
    if (!f) return;
    const j: Jornada = {
      fecha: this.fecha(), especial: this.especial(), trabajador_id: id, tipo: f.tipo, menudos: f.menudos, tarifa: this.tarifa(f),
    };
    try {
      await this.camal.guardarJornada(j);
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo guardar.');
    }
  }

  private async guardarTodo(): Promise<void> {
    const ids = [...this.pendientes.keys()];
    for (const id of ids) {
      clearTimeout(this.pendientes.get(id));
      await this.guardarFila(id);
    }
  }

  /** Deja guardados los gastos del día con las tarifas de hoy (para el ticket semanal). */
  private async sincronizarGastos(): Promise<void> {
    if (!this.menudosDia()) return;
    let cambio = false;
    for (const l of this.lineasGasto()) {
      const g = this.gastos().find((x) => x.tipo === l.tipo);
      if (g && g.cantidad === l.cantidad && (g.pagado || g.monto === l.monto)) continue;
      // Si ya se pagó, se respeta lo pagado; si no, se actualiza la cantidad.
      await this.camal.guardarGasto({
        id: g?.id, fecha: this.fecha(), especial: this.especial(), tipo: l.tipo,
        cantidad: l.cantidad, tarifa: g?.pagado ? g.tarifa : l.tarifa, monto: g?.pagado ? g.tarifa * l.cantidad : l.monto,
        pagado: g?.pagado ?? false,
      });
      cambio = true;
    }
    if (cambio) this.gastos.set(await this.camal.gastos(this.fecha(), this.fecha(), this.especial()));
  }

  private async cargar(): Promise<void> {
    try {
      const f = this.fecha();
      const [trab, jor, dias, gastos, tarifas] = await Promise.all([
        this.camal.trabajadores(true),
        this.camal.jornadas(f, f, this.especial()),
        this.camal.dias(f, f),
        this.camal.gastos(f, f, this.especial()),
        this.camal.tarifas(),
      ]);
      this.tarifas.set(tarifas);
      this.dias.set(dias.filter((d) => d.especial === this.especial()));
      this.gastos.set(gastos);
      this.cabezas.set(this.gasto('descarne')?.cantidad.toString() ?? '');
      this.filas.set(
        trab.map((t) => {
          const j = jor.find((x) => x.trabajador_id === t.id);
          return { trabajador: t, tipo: j?.tipo ?? 'camal', menudos: j?.menudos ?? 0 };
        }),
      );
      await this.sincronizarGastos();
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }
}
