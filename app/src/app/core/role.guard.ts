import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Rol, puedeEntrar } from './roles';

export function roleGuard(rol: Rol): CanMatchFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.listo;
    if (puedeEntrar(auth.rol(), rol)) {
      return true;
    }
    return router.createUrlTree(['/login']);
  };
}
