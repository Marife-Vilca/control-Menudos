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
  seccion('mercado'),
  seccion('especial'),
  seccion('admin', [
    { path: 'usuarios', loadComponent: () => import('./features/admin/usuarios.page').then((m) => m.UsuariosPage) },
  ]),
  { path: '**', redirectTo: 'login' },
];
