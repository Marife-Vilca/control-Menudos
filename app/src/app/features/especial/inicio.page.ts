import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { finMes, hoyISO, inicioMes, lunesDe, sumarDias, textoMes, textoSemana } from '../../shared/fechas';
import { soles } from '../../shared/numeros';
import { CamalService, GastoCamal, Jornada, OrdenPago, ultimasPorDestino } from '../camal/camal.service';
import { Gasto, MercadoService, Saldo, Venta } from '../mercado/mercado.service';
import { EspecialService, Yape } from './especial.service';
import { AvisosService } from '../../core/avisos.service';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

@Component({
  selector: 'app-especial-inicio',
  imports: [RouterLink],
  templateUrl: './inicio.page.html',
  styleUrls: ['../mercado/mercado.scss', './inicio.page.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class EspecialInicioPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly api = inject(EspecialService);
  private readonly mercado = inject(MercadoService);
  private readonly camal = inject(CamalService);
  protected readonly auth = inject(AuthService);

  readonly hoy = hoyISO();
  readonly lunes = lunesDe(this.hoy);
  readonly mesAnt = inicioMes(sumarDias(inicioMes(this.hoy), -1));
  readonly nombreMesAnt = MESES[Number(this.mesAnt.slice(5, 7)) - 1];
  readonly periodo = signal<'semana' | 'mes'>('semana');
  readonly ordenes = signal<OrdenPago[]>([]);
  readonly yapes = signal<Yape[]>([]);
  readonly camalPorCobrar = signal(0);
  readonly saldos = signal<Saldo[]>([]);
  readonly ventas = signal<Venta[]>([]);
  readonly gastos = signal<Gasto[]>([]);
  readonly jornadas = signal<Jornada[]>([]);
  readonly gastosCamal = signal<GastoCamal[]>([]);
  readonly costo = signal({ semana: 0, mes: 0, mesAnt: 0 });
  readonly porRevisar = signal(0);
  readonly cajasPend = signal(0);
  readonly mesAntDatos = signal({ ventas: 0, gastos: 0, lavado: 0 });
  readonly soles = soles;
  readonly sumaYape = (a: number, y: Yape) => a + y.monto;
  readonly sumaSaldo = (a: number, s: Saldo) => a + s.debe;

  readonly desde = computed(() => (this.periodo() === 'semana' ? this.lunes : inicioMes(this.hoy)));
  readonly hasta = computed(() => (this.periodo() === 'semana' ? sumarDias(this.lunes, 6) : finMes(this.hoy)));
  readonly rango = computed(() => (this.periodo() === 'semana' ? textoSemana(this.lunes) : textoMes(this.hoy)));
  private en = <T extends { fecha: string }>(xs: T[]) => xs.filter((x) => x.fecha >= this.desde() && x.fecha <= this.hasta());

  readonly pendientes = computed(() => ultimasPorDestino(this.ordenes()).filter((o) => o.estado === 'enviada'));
  readonly porPagar = computed(() => this.pendientes().reduce((a, o) => a + o.total, 0));
  readonly yapesPend = computed(() => this.yapes().filter((y) => !y.confirmado));
  readonly deben = computed(() => new Set(this.saldos().map((s) => s.cliente_id)).size);

  readonly dinero = computed(() => {
    const v = this.en(this.ventas());
    const mercado = v.filter((x) => x.origen === 'mercado').reduce((a, x) => a + x.total, 0);
    const camalV = v.filter((x) => x.origen === 'camal').reduce((a, x) => a + x.total, 0);
    const costo = this.periodo() === 'semana' ? this.costo().semana : this.costo().mes;
    const lavado = this.en(this.jornadas()).reduce((a, j) => a + j.menudos * j.tarifa, 0) + this.en(this.gastosCamal()).reduce((a, g) => a + g.monto, 0);
    const gastos = this.en(this.gastos()).filter((g) => g.categoria === 'negocio').reduce((a, g) => a + g.monto, 0);
    const ganancia = mercado + camalV - costo - lavado - gastos;
    return {
      ganancia, sub: `vendió ${soles(mercado + camalV)}`,
      lineas: [
        { txt: 'Ventas del mercado', monto: mercado }, { txt: 'Ventas del camal', monto: camalV },
        { txt: '− Menudos del camal', monto: -costo }, { txt: '− Lavado, movilidad y descarne', monto: -lavado }, { txt: '− Gastos del negocio', monto: -gastos },
      ],
    };
  });

  readonly tareas = computed(() => [
    { n: this.pendientes().length, txt: 'Órdenes por pagar', sub: 'las manda el Camal', monto: this.pendientes().reduce((a, o) => a + o.total, 0), ruta: '/especial/ordenes' },
    { n: this.yapesPend().length, txt: 'Yapes por confirmar', sub: 'revisa tu Yape', monto: this.yapesPend().reduce((a, y) => a + y.monto, 0) + this.camalPorCobrar(), ruta: '/especial/yapes' },
    { n: this.porRevisar(), txt: 'Pagos del mercado por revisar', sub: 'a sus proveedores', monto: null, ruta: '/especial/mercado' },
    { n: this.cajasPend(), txt: 'Cajas por recibir', sub: 'plata del mercado', monto: null, ruta: '/especial/mercado' },
    { n: this.deben(), txt: 'Clientes que deben', sub: 'día por día', monto: this.saldos().reduce((a, s) => a + s.debe, 0), ruta: '/especial/deudas' },
  ].filter((t) => t.n > 0));

  readonly proveedoresMes = computed(() => {
    const d = this.mesAntDatos();
    const ganancia = d.ventas - this.costo().mesAnt - d.lavado - d.gastos;
    const pagado = this.ordenes().filter((o) => o.estado === 'pagada' && o.destinatario_tipo === 'proveedor' && o.fecha >= inicioMes(this.hoy))
      .reduce((a, o) => a + (o.pagado_monto ?? o.total), 0);
    const queda = ganancia - pagado;
    return { ganancia, pagado, queda, pct: ganancia > 0 ? Math.min(100, Math.round((pagado / ganancia) * 100)) : 0 };
  });

  async ngOnInit(): Promise<void> {
    try {
      const desde = this.mesAnt;
      const hasta = sumarDias(this.lunes, 6) > finMes(this.hoy) ? sumarDias(this.lunes, 6) : finMes(this.hoy);
      const finAnt = finMes(this.mesAnt);
      const [o, y, vc, s, v, g, j, gc, cs, cm, ca, co, pp, cj] = await Promise.all([
        this.api.ordenes(), this.api.yapes(this.hoy), this.api.ventasCamalPorCobrar(this.hoy), this.mercado.saldos(),
        this.mercado.ventas(desde, hasta), this.mercado.gastos(desde, hasta), this.camal.jornadas(desde, hasta), this.camal.gastos(desde, hasta),
        this.mercado.costoCamal(this.lunes, sumarDias(this.lunes, 6)), this.mercado.costoCamal(inicioMes(this.hoy), finMes(this.hoy)),
        this.mercado.costoCamal(this.mesAnt, finAnt), this.mercado.compras(sumarDias(this.hoy, -14), this.hoy),
        this.mercado.pagosProveedores(sumarDias(this.hoy, -14), this.hoy), this.api.cajas(sumarDias(this.hoy, -14)),
      ]);
      this.ordenes.set(o); this.yapes.set(y);
      this.camalPorCobrar.set(
        vc.filter((x) => !x.cobrado && !x.reemplazada_por && this.hoy <= sumarDias(x.fecha, 1))
          .reduce((a, x) => a + (s.find((z) => z.venta_id === x.id)?.debe ?? 0), 0),
      );
      this.saldos.set(s); this.ventas.set(v); this.gastos.set(g); this.jornadas.set(j); this.gastosCamal.set(gc);
      this.costo.set({ semana: cs, mes: cm, mesAnt: ca });
      this.porRevisar.set(co.filter((c) => c.pagado > 0 && !(c as { revision?: string }).revision).length + pp.filter((p) => !(p as { revision?: string }).revision).length);
      this.cajasPend.set(cj.filter((c) => !c.recibido_por_especial && c.contado !== null).length);
      const ant = <T extends { fecha: string }>(xs: T[]) => xs.filter((x) => x.fecha >= this.mesAnt && x.fecha <= finAnt);
      this.mesAntDatos.set({
        ventas: ant(v).reduce((a, x) => a + x.total, 0),
        gastos: ant(g).filter((x) => x.categoria === 'negocio').reduce((a, x) => a + x.monto, 0),
        lavado: ant(j).reduce((a, x) => a + x.menudos * x.tarifa, 0) + ant(gc).reduce((a, x) => a + x.monto, 0),
      });
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
