import { Routes } from '@angular/router';

export const camalRoutes: Routes = [
  { path: '', loadComponent: () => import('./inicio.page').then((m) => m.CamalInicioPage) },
];
