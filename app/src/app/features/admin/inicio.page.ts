import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { CICLO_CAMAL, CICLO_MERCADO, cicloDe, finMes, hoyISO, inicioMes, lunesDe, sumarDias } from '../../shared/fechas';
import { soles, solesRedondo } from '../../shared/numeros';
import { CamalService, OrdenPago, ultimasPorDestino } from '../camal/camal.service';
import { Compra, MercadoService, PagoProveedor, ProveedorM, Saldo } from '../mercado/mercado.service';
import { EspecialService } from '../especial/especial.service';
import { AdminService } from './admin.service';
import { cargarDatos } from './datos';
import { Datos, cuenta, faltanteCaja } from './finanzas';
import { AvisosService } from '../../core/avisos.service';

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MESES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

@Component({
  selector: 'app-admin-inicio',
  imports: [RouterLink],
  templateUrl: './inicio.page.html',
  styleUrls: ['../mercado/mercado.scss', './admin.scss'],
  host: { class: 'pantalla', role: 'main' },
})
export class AdminInicioPage implements OnInit {
  private readonly avisos = inject(AvisosService);
  private readonly admin = inject(AdminService);
  private readonly mercado = inject(MercadoService);
  private readonly camal = inject(CamalService);
  private readonly especial = inject(EspecialService);
  protected readonly auth = inject(AuthService);

  readonly hoy = hoyISO();
  readonly anio = this.hoy.slice(0, 4);
  readonly cicloCamal = cicloDe(this.hoy, CICLO_CAMAL);
  readonly cicloMercado = cicloDe(this.hoy, CICLO_MERCADO);
  readonly mesTxt = MESES_L[Number(this.hoy.slice(5, 7)) - 1];
  readonly datos = signal<Datos | null>(null);
  readonly saldos = signal<Saldo[]>([]);
  readonly ordenes = signal<OrdenPago[]>([]);
  readonly provM = signal<{ provs: ProveedorM[]; compras: Compra[]; pagos: PagoProveedor[] }>({ provs: [], compras: [], pagos: [] });
  readonly perdidasData = signal<{ txt: string; sub: string; monto: number }[]>([]);
  readonly sinPeso = signal(0);
  readonly rolesHoy = signal({ camal: 0, mercado: 0, especial: 0 });
  readonly soles = soles;

  readonly mes = computed(() => (this.datos() ? cuenta(this.datos()!, inicioMes(this.hoy), this.hoy) : null));
  readonly mesAnt = computed(() => {
    const ini = inicioMes(sumarDias(inicioMes(this.hoy), -1));
    return this.datos() ? cuenta(this.datos()!, ini, finMes(ini)) : null;
  });
  readonly semanaGastos = computed(() => {
    if (!this.datos()) return 0;
    const c = cuenta(this.datos()!, lunesDe(this.hoy), this.hoy);
    return c.casa + c.negocio + c.camalGastos;
  });
  readonly teDeben = computed(() => ({ total: this.saldos().reduce((a, s) => a + s.debe, 0), n: new Set(this.saldos().map((s) => s.cliente_id)).size }));
  readonly debes = computed(() => {
    const camal = ultimasPorDestino(this.ordenes()).filter((o) => o.estado === 'enviada' && o.destinatario_tipo === 'proveedor');
    const { provs, compras, pagos } = this.provM();
    const merc = provs.map((p) => ({ n: p.nombre, d: compras.filter((c) => c.proveedor_id === p.id).reduce((a, c) => a + c.debe, 0) - pagos.filter((x) => x.proveedor_id === p.id).reduce((a, x) => a + x.monto, 0) }))
      .filter((x) => x.d > 0.004);
    const nombres = [...camal.map((o) => o.destinatario_nombre ?? ''), ...merc.map((x) => x.n)].filter(Boolean);
    return { total: camal.reduce((a, o) => a + o.total, 0) + merc.reduce((a, x) => a + x.d, 0), sub: nombres.slice(0, 2).join(' y ') + (nombres.length > 2 ? ` y ${nombres.length - 2} más` : '') };
  });
  readonly meses = computed(() => {
    const d = this.datos();
    if (!d) return [];
    const hastaMes = Number(this.hoy.slice(5, 7));
    const lista = Array.from({ length: hastaMes }, (_, i) => {
      const ini = `${this.anio}-${String(i + 1).padStart(2, '0')}-01`;
      return { txt: MESES[i], g: cuenta(d, ini, finMes(ini)).ganancia };
    });
    const max = Math.max(1, ...lista.map((x) => Math.abs(x.g)));
    return lista.map((x) => ({ ...x, monto: solesRedondo(Math.abs(x.g)), alto: Math.max(3, Math.round((Math.abs(x.g) / max) * 90)), neg: x.g < 0 }));
  });
  readonly totalPerdido = computed(() => this.perdidasData().reduce((a, p) => a + p.monto, 0));

  async ngOnInit(): Promise<void> {
    try {
      const desde = `${this.anio}-01-01` < inicioMes(sumarDias(inicioMes(this.hoy), -1)) ? `${this.anio}-01-01` : inicioMes(sumarDias(inicioMes(this.hoy), -1));
      const ini = inicioMes(this.hoy);
      const [d, s, o, provs, compras, pagos, aj, red, cajas, conteo, yapes] = await Promise.all([
        cargarDatos(this.mercado, this.camal, desde, this.hoy), this.mercado.saldos(), this.especial.ordenes(),
        this.mercado.proveedores(), this.mercado.compras(null, this.hoy), this.mercado.pagosProveedores(null, this.hoy),
        this.admin.ajustesStock(ini, this.hoy), this.admin.ventasRedondeadas(ini, this.hoy), this.admin.cajas(ini, this.hoy),
        this.camal.contarMenudos(), this.especial.yapes(this.hoy),
      ]);
      this.datos.set(d); this.saldos.set(s); this.ordenes.set(o); this.provM.set({ provs, compras, pagos });
      this.sinPeso.set(conteo.sinPeso);
      const piezas = aj.reduce((a, x) => a + -x.piezas * (x.productos?.precio_base ?? 0), 0);
      const redondeo = red.reduce((a, x) => a + x.perdido, 0);
      const faltan = cajas.reduce((a, c) => a + faltanteCaja(c.nota), 0);
      this.perdidasData.set([
        { txt: 'Faltantes de caja', sub: `${cajas.filter((c) => faltanteCaja(c.nota) > 0).length} días no cuadró`, monto: faltan },
        { txt: 'Piezas malas o descartadas', sub: `${aj.length} ajuste${aj.length === 1 ? '' : 's'} en Stock`, monto: piezas },
        { txt: 'Deudas redondeadas', sub: `${red.length} venta${red.length === 1 ? '' : 's'}`, monto: redondeo },
      ]);
      const enCiclo = (fecha: string, desdeCiclo: string) => fecha >= desdeCiclo && fecha <= this.hoy;
      this.rolesHoy.set({
        camal: d.dias.filter((x) => enCiclo(x.fecha, this.cicloCamal.desde)).reduce((a, x) => a + x.menudos.length, 0),
        mercado: d.ventas.filter((v) => v.origen === 'mercado' && enCiclo(v.fecha, this.cicloMercado.desde)).length,
        especial: ultimasPorDestino(o).filter((x) => x.estado === 'enviada').length + yapes.filter((y) => !y.confirmado).length,
      });
    } catch (e) { this.avisos.error(e instanceof Error ? e.message : 'No se pudo cargar.'); }
  }
}
