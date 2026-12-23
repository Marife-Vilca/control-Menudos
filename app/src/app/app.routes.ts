import { Routes } from '@angular/router';
import { SECCIONES } from './core/navegacion';
import { Rol } from './core/roles';
import { roleGuard } from './core/role.guard';

const proximamente = () => import('./shared/pages/proximamente.page').then((m) => m.ProximamentePage);

/** Rutas de una sección: las pantallas hechas vienen del rol; el resto muestra "la estoy terminando". */
function seccion(rol: Rol, hechas: Routes = []): Routes[number] {
  const listas = new Set(hechas.map((r) => r.path));
  const children: Routes = [
    ...hechas.map((r) => ({
      ...r,
      data: { titulo: SECCIONES[rol].menu.find((m) => m.ruta === r.path)?.texto, ...r.data },
    })),
    ...SECCIONES[rol].menu
      .filter((m) => !listas.has(m.ruta))
      .map((m) => ({ path: m.ruta, pathMatch: 'full' as const, loadComponent: proximamente, data: { titulo: m.texto } })),
    { path: '**', redirectTo: '' },
  ];
  return {
    path: rol,
    canMatch: [roleGuard(rol)],
    data: { rol },
    loadComponent: () => import('./shared/layout/seccion.layout').then((m) => m.SeccionLayout),
    children,
  };
}



export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', loadComponent: () => import('./features/login/login.page').then((m) => m.LoginPage) },
  seccion('camal', [
    { path: '', pathMatch: 'full', loadComponent: () => import('./features/camal/inicio.page').then((m) => m.CamalInicioPage) },
    { path: 'registrar', loadComponent: () => import('./features/camal/registrar.page').then((m) => m.RegistrarPage) },
    { path: 'pesos', loadComponent: () => import('./features/camal/pesos.page').then((m) => m.PesosPage) },
    { path: 'jornada', loadComponent: () => import('./features/camal/jornada.page').then((m) => m.JornadaPage) },
    { path: 'pagos', loadComponent: () => import('./features/camal/pagos.page').then((m) => m.PagosPage) },
    { path: 'reparto', loadComponent: () => import('./features/camal/reparto.page').then((m) => m.RepartoPage) },
    { path: 'ventas', loadComponent: () => import('./features/camal/ventas.page').then((m) => m.VentasPage) },
    { path: 'config', loadComponent: () => import('./features/camal/config.page').then((m) => m.ConfigPage) },
  ]),
  seccion('mercado', [
    { path: '', pathMatch: 'full', loadComponent: () => import('./features/mercado/inicio.page').then((m) => m.MercadoInicioPage) },
    { path: 'mayor', loadComponent: () => import('./features/mercado/mayor.page').then((m) => m.MayorPage) },
    { path: 'menor', loadComponent: () => import('./features/mercado/menor.page').then((m) => m.MenorPage) },
    { path: 'cuentas', loadComponent: () => import('./features/mercado/cuentas.page').then((m) => m.CuentasPage) },
    { path: 'compras', loadComponent: () => import('./features/mercado/compras.page').then((m) => m.ComprasPage) },
    { path: 'gastos', loadComponent: () => import('./features/mercado/gastos.page').then((m) => m.GastosPage) },
    { path: 'caja', loadComponent: () => import('./features/mercado/caja.page').then((m) => m.CajaPage) },
    { path: 'clientes', loadComponent: () => import('./features/mercado/clientes.page').then((m) => m.ClientesPage) },
    { path: 'productos', loadComponent: () => import('./features/mercado/productos.page').then((m) => m.ProductosPage) },
    { path: 'mercados', loadComponent: () => import('./features/mercado/mercados.page').then((m) => m.MercadosPage) },
  ]),
  seccion('especial', [
    { path: '', pathMatch: 'full', loadComponent: () => import('./features/especial/inicio.page').then((m) => m.EspecialInicioPage) },
    { path: 'ordenes', loadComponent: () => import('./features/especial/ordenes.page').then((m) => m.OrdenesPage) },
    { path: 'yapes', loadComponent: () => import('./features/especial/yapes.page').then((m) => m.YapesPage) },
    { path: 'deudas', loadComponent: () => import('./features/especial/deudas.page').then((m) => m.DeudasPage) },
    { path: 'mercado', loadComponent: () => import('./features/especial/mercado.page').then((m) => m.RevisarMercadoPage) },
  ]),
  seccion('admin', [
    { path: '', pathMatch: 'full', loadComponent: () => import('./features/admin/inicio.page').then((m) => m.AdminInicioPage) },
    { path: 'finanzas', loadComponent: () => import('./features/admin/finanzas.page').then((m) => m.FinanzasPage) },
    { path: 'gastos', loadComponent: () => import('./features/admin/gastos.page').then((m) => m.AdminGastosPage) },
    { path: 'clientes', loadComponent: () => import('./features/admin/clientes.page').then((m) => m.AdminClientesPage) },
    { path: 'canastas', loadComponent: () => import('./features/admin/canastas.page').then((m) => m.CanastasPage) },
    { path: 'movimientos', loadComponent: () => import('./features/admin/movimientos.page').then((m) => m.MovimientosPage) },
    { path: 'yapes', loadComponent: () => import('./features/admin/yapes.page').then((m) => m.AdminYapesPage) },
    { path: 'usuarios', loadComponent: () => import('./features/admin/usuarios.page').then((m) => m.UsuariosPage) },
  ]),
  { path: '**', redirectTo: 'login' },
];
