import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Rol } from './roles';

export function roleGuard(rol: Rol): CanMatchFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await auth.listo;
    const actual = auth.rol();
    if (actual === rol || actual === 'admin') {
      return true;
    }
    return router.createUrlTree(['/login']);
  };
}
