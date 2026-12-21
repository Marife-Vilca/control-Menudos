import { Routes } from '@angular/router';

export const adminRoutes: Routes = [
  { path: '', loadComponent: () => import('./inicio.page').then((m) => m.AdminInicioPage) },
];
