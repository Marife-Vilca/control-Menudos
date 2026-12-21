import { Routes } from '@angular/router';
import { roleGuard } from './core/role.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login',
    loadComponent: () => import('./features/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'camal',
    canMatch: [roleGuard('camal')],
    loadChildren: () => import('./features/camal/camal.routes').then((m) => m.camalRoutes),
  },
  {
    path: 'mercado',
    canMatch: [roleGuard('mercado')],
    loadChildren: () => import('./features/mercado/mercado.routes').then((m) => m.mercadoRoutes),
  },
  {
    path: 'especial',
    canMatch: [roleGuard('especial')],
    loadChildren: () => import('./features/especial/especial.routes').then((m) => m.especialRoutes),
  },
  {
    path: 'admin',
    canMatch: [roleGuard('admin')],
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
  },
  { path: '**', redirectTo: 'login' },
];
