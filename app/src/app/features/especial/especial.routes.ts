import { Routes } from '@angular/router';

export const especialRoutes: Routes = [
  { path: '', loadComponent: () => import('./inicio.page').then((m) => m.EspecialInicioPage) },
];
