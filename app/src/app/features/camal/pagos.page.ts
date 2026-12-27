import { Component, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { AvatarComponent } from '../../shared/components/avatar.component';
import { diaCorto, ddmm, hoyISO, lunesDe, sumarDias } from '../../shared/fechas';
import { guardarComoImagen } from '../../shared/imagen';
import { soles } from '../../shared/numeros';
import {
  CamalService, DestinoOrden, DiaCamal, EstadoOrden, GastoCamal, Jornada, OrdenPago, Proveedor, Trabajador, costoDia,
} from './camal.service';
import { AvisosService } from '../../core/avisos.service';
import { borrador } from '../../core/borrador';

type Ticket = 'prov' | 'lav' | 'mov' | 'desc';

interface FilaPago {
  clave: string;
  nombre: string;
  color: string | null;
  tipo: string;
  destino: DestinoOrden;
  proveedorId: number | null;
  trabajadorId: number | null;
  semana: number;
  anterior: number;
  total: number;
  estado: EstadoOrden;
  ticket: Ticket;
}

@Component({
  selector: 'app-camal-pagos',
  imports: [AvatarComponent],
  templateUrl: './pagos.page.html',
  styleUrl: './pagos.page.scss',
  host: { class: 'pantalla', role: 'main' },
})
export class PagosPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly camal = inject(CamalService);
  private readonly ticketEl = viewChild<ElementRef<HTMLElement>>('hoja');

  readonly lunes = signal(lunesDe(hoyISO()));
  readonly dias = signal<DiaCamal[]>([]);
  readonly jornadas = signal<Jornada[]>([]);
  readonly gastos = signal<GastoCamal[]>([]);
  readonly ordenes = signal<OrdenPago[]>([]);
  readonly anteriores = signal<OrdenPago[]>([]);
  readonly proveedores = signal<Proveedor[]>([]);
  readonly trabajadores = signal<Trabajador[]>([]);
  readonly ticket = signal<Ticket>('prov');
  readonly provSel = signal<number | null>(null);
  readonly trabSel = signal<number | null>(null);
  readonly ocupado = signal<string | null>(null);

  readonly soles = soles;
  readonly diaCorto = diaCorto;
  readonly domingo = computed(() => sumarDias(this.lunes(), 6));
  readonly rango = computed(() => `Semana del ${ddmm(this.lunes())} al ${ddmm(sumarDias(this.lunes(), 5))}`);

  readonly filas = computed<FilaPago[]>(() => {
    const filas: FilaPago[] = [];
    const orden = (destino: DestinoOrden, id: number | null) =>
      this.ordenes().find(
        (o) => o.destinatario_tipo === destino && (destino === 'proveedor' ? o.proveedor_id === id : destino === 'trabajador' ? o.trabajador_id === id : true),
      );
    const anterior = (destino: DestinoOrden, id: number | null) =>
      this.anteriores()
        .filter((o) => o.destinatario_tipo === destino && (destino === 'proveedor' ? o.proveedor_id === id : destino === 'trabajador' ? o.trabajador_id === id : true))
        .reduce((a, o) => a + o.total, 0);

    for (const p of this.proveedores()) {
      const dias = this.dias().filter((d) => d.proveedor_id === p.id);
      if (!dias.length) continue;
      const semana = dias.reduce((a, d) => a + costoDia(d).total, 0);
      const ant = anterior('proveedor', p.id);
      const o = orden('proveedor', p.id);
      filas.push({
        clave: 'p' + p.id, nombre: p.nombre, color: p.color, tipo: 'Proveedor' + (p.tiene_lavador ? ' · incluye su lavador' : ''),
        destino: 'proveedor', proveedorId: p.id, trabajadorId: null, semana, anterior: ant, total: o ? o.total : semana + ant,
        estado: o?.estado ?? 'por_ordenar', ticket: 'prov',
      });
    }
    for (const t of this.trabajadores()) {
      const js = this.jornadas().filter((j) => j.trabajador_id === t.id && j.menudos > 0);
      if (!js.length) continue;
      const n = js.reduce((a, j) => a + j.menudos, 0);
      const semana = js.reduce((a, j) => a + j.menudos * j.tarifa, 0);
      const ant = anterior('trabajador', t.id);
      const o = orden('trabajador', t.id);
      filas.push({
        clave: 't' + t.id, nombre: t.nombre, color: null, tipo: `Lavador · ${n} menudos`, destino: 'trabajador',
        proveedorId: null, trabajadorId: t.id, semana, anterior: ant, total: o ? o.total : semana + ant,
        estado: o?.estado ?? 'por_ordenar', ticket: 'lav',
      });
    }
    const mov = this.gastos().filter((g) => g.tipo === 'movilidad' || g.tipo === 'flete');
    if (mov.length) {
      const moto = mov.filter((g) => g.tipo === 'movilidad').reduce((a, g) => a + g.monto, 0);
      const flete = mov.filter((g) => g.tipo === 'flete').reduce((a, g) => a + g.monto, 0);
      const o = orden('movilidad', null);
      const todoPagado = mov.every((g) => g.pagado);
      filas.push({
        clave: 'mov', nombre: 'Movilidad', color: null, tipo: `Mototaxi ${moto.toFixed(0)} + flete ${flete.toFixed(0)}`,
        destino: 'movilidad', proveedorId: null, trabajadorId: null, semana: moto + flete, anterior: 0, total: moto + flete,
        estado: todoPagado ? 'pagada' : o?.estado ?? 'por_ordenar', ticket: 'mov',
      });
    }
    const desc = this.gastos().filter((g) => g.tipo === 'descarne');
    const antDesc = anterior('descarne', null);
    if (desc.length || antDesc) {
      const semana = desc.reduce((a, g) => a + g.monto, 0);
      const o = orden('descarne', null);
      filas.push({
        clave: 'desc', nombre: 'Descarne', color: null, tipo: `Semana ${semana.toFixed(0)} + anterior ${antDesc.toFixed(0)}`,
        destino: 'descarne', proveedorId: null, trabajadorId: null, semana, anterior: antDesc, total: o ? o.total : semana + antDesc,
        estado: o?.estado ?? 'por_ordenar', ticket: 'desc',
      });
    }
    return filas;
  });

  // ---- Ticket de proveedor
  readonly provTicket = computed(() => {
    const id = this.provSel() ?? this.filas().find((f) => f.destino === 'proveedor')?.proveedorId ?? null;
    const p = this.proveedores().find((x) => x.id === id);
    if (!p) return null;
    const fila = this.filas().find((f) => f.proveedorId === p.id);
    const dias = this.dias()
      .filter((d) => d.proveedor_id === p.id)
      .map((d) => {
        const c = costoDia(d);
        return {
          dia: diaCorto(d.fecha) + (d.especial ? ' · especial' : ''),
          kg: c.kg.toFixed(1) + ' kg',
          pesos: d.menudos.map((m) => (m.peso_kg === null ? '—' : m.peso_kg.toFixed(1))),
          detalle: `${soles(c.menudos)}${c.agua ? ' + agua ' + c.agua.toFixed(0) : ''}${c.lavador ? ' + lavador ' + c.lavador.toFixed(0) : ''}`,
          total: soles(c.total),
          sinPeso: c.sinPeso,
          fecha: d.fecha,
        };
      });
    return {
      p,
      precio: `S/ ${p.precio_kg.toFixed(2)}/kg${p.agua_por_menudo ? ' · agua S/ ' + p.agua_por_menudo : ''}${p.tiene_lavador ? ' · lavador S/ ' + p.tarifa_lavador : ''}`,
      dias,
      semana: fila?.semana ?? 0,
      anterior: fila?.anterior ?? 0,
      total: fila?.total ?? 0,
      avisos: dias.filter((d) => d.sinPeso).map((d) => `${d.dia}: ${d.sinPeso} menudo${d.sinPeso > 1 ? 's' : ''} sin peso, se suman cuando llegue el peso.`),
    };
  });

  readonly lavTicket = computed(() => {
    const id = this.trabSel() ?? this.filas().find((f) => f.destino === 'trabajador')?.trabajadorId ?? null;
    const t = this.trabajadores().find((x) => x.id === id);
    if (!t) return null;
    const lineas = this.jornadas()
      .filter((j) => j.trabajador_id === t.id && j.menudos > 0)
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((j) => ({ txt: `${diaCorto(j.fecha)} · ${j.menudos} menudos × ${soles(j.tarifa)}${j.tipo === 'chacra' ? ' (chacra)' : ''}`, monto: j.menudos * j.tarifa, n: j.menudos }));
    return { t, lineas, n: lineas.reduce((a, l) => a + l.n, 0), total: lineas.reduce((a, l) => a + l.monto, 0) };
  });

  readonly movTicket = computed(() => {
    const porTipo = (tipo: 'movilidad' | 'flete') =>
      this.gastos().filter((g) => g.tipo === tipo).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const moto = porTipo('movilidad');
    const flete = porTipo('flete');
    return {
      tarifaMoto: moto[0]?.tarifa ?? 0,
      tarifaFlete: flete[0]?.tarifa ?? 0,
      moto: moto.map((g) => ({ txt: `${diaCorto(g.fecha)} · ${g.cantidad} menudos`, monto: g.monto, pagado: g.pagado })),
      fleteViajes: flete.reduce((a, g) => a + g.cantidad, 0),
      fleteDias: flete.map((g) => diaCorto(g.fecha).slice(0, 3)).join(', '),
      fleteMonto: flete.reduce((a, g) => a + g.monto, 0),
      fletePagado: flete.length > 0 && flete.every((g) => g.pagado),
      total: [...moto, ...flete].reduce((a, g) => a + g.monto, 0),
    };
  });

  readonly descTicket = computed(() => {
    const d = this.gastos().filter((g) => g.tipo === 'descarne').sort((a, b) => a.fecha.localeCompare(b.fecha));
    const fila = this.filas().find((f) => f.destino === 'descarne');
    return {
      tarifa: d[0]?.tarifa ?? 0,
      lineas: d.map((g) => ({ txt: `${diaCorto(g.fecha)} · ${g.cantidad} cabezas`, monto: g.monto })),
      cabezas: d.reduce((a, g) => a + g.cantidad, 0),
      semana: fila?.semana ?? 0,
      anterior: fila?.anterior ?? 0,
      total: fila?.total ?? 0,
      estado: fila?.estado ?? 'por_ordenar',
    };
  });

  private readonly borrador = borrador('camal.pagos', {
    lunes: this.lunes,
    ticket: this.ticket,
    provSel: this.provSel,
    trabSel: this.trabSel,
  });

  async ngOnInit(): Promise<void> {
    this.borrador.restaurar();
    await this.cargar();
  }

  async moverSemana(delta: number): Promise<void> {
    this.lunes.set(sumarDias(this.lunes(), delta * 7));
    this.provSel.set(null);
    this.trabSel.set(null);
    await this.cargar();
  }

  ver(f: FilaPago): void {
    this.ticket.set(f.ticket);
    if (f.proveedorId) this.provSel.set(f.proveedorId);
    if (f.trabajadorId) this.trabSel.set(f.trabajadorId);
  }

  textoBoton(f: FilaPago): string {
    if (f.estado === 'pagada') return '✓ Pagado';
    if (f.estado === 'enviada') return 'En Especial';
    return f.destino === 'descarne' ? 'Enviar a Especial' : 'Dar orden';
  }

  async darOrden(f: FilaPago): Promise<void> {
    if (f.estado !== 'por_ordenar' || f.total <= 0) return;
    this.ocupado.set(f.clave);
    try {
      await this.camal.darOrden({
        fecha: this.lunes(), destinatario_tipo: f.destino, proveedor_id: f.proveedorId, trabajador_id: f.trabajadorId,
        destinatario_nombre: f.nombre, monto: f.semana, anterior: f.anterior,
      });
      await this.cargar();
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo dar la orden.');
    } finally {
      this.ocupado.set(null);
    }
  }

  async guardarImagen(): Promise<void> {
    const el = this.ticketEl()?.nativeElement;
    if (!el) return;
    try {
      await guardarComoImagen(el, `ticket-${this.ticket()}-${this.lunes()}`);
    } catch {
      this.avisos.error('No se pudo crear la imagen del ticket.');
    }
  }

  private async cargar(): Promise<void> {
    const desde = this.lunes();
    const hasta = this.domingo();
    try {
      const [dias, jor, gas, ord, ant, prov, trab] = await Promise.all([
        this.camal.dias(desde, hasta),
        this.camal.jornadas(desde, hasta),
        this.camal.gastos(desde, hasta),
        this.camal.ordenes(desde, hasta),
        this.camal.ordenesPendientesAntes(desde),
        this.camal.proveedores(),
        this.camal.trabajadores(),
      ]);
      this.dias.set(dias);
      this.jornadas.set(jor);
      this.gastos.set(gas);
      this.ordenes.set(ord);
      this.anteriores.set(ant);
      this.proveedores.set(prov);
      this.trabajadores.set(trab);
    } catch (e) {
      this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.');
    }
  }
}
