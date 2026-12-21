import { Routes } from '@angular/router';

export const mercadoRoutes: Routes = [
  { path: '', loadComponent: () => import('./inicio.page').then((m) => m.MercadoInicioPage) },
];
