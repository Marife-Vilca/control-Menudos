import { DestroyRef, WritableSignal, inject } from '@angular/core';
import { hoyISO } from '../shared/fechas';
import { AuthService } from './auth.service';
import { guardarLocal, leerLocal, quitarLocales } from './local';

const PREFIJO = 'vc.borrador.';

export type Campo = WritableSignal<any> | { leer: () => unknown; poner: (v: any) => void };

export function borrador(nombre: string, campos: Record<string, Campo>, activo: () => boolean = () => true) {
  const auth = inject(AuthService);
  const clave = () => `${PREFIJO}${auth.perfil()?.user_id ?? ''}.${nombre}`;
  let listo = false;

  const guardar = () => {
    if (!listo || !activo()) return;
    const datos = Object.fromEntries(
      Object.entries(campos).map(([k, c]) => {
        const v = typeof c === 'function' ? c() : c.leer();
        return [k, v instanceof Set ? { conjunto: [...v] } : v];
      }),
    );
    guardarLocal(clave(), { dia: hoyISO(), datos });
  };

  const alOcultar = () => { if (document.visibilityState === 'hidden') guardar(); };
  window.addEventListener('pagehide', guardar);
  document.addEventListener('visibilitychange', alOcultar);
  inject(DestroyRef).onDestroy(() => {
    guardar();
    window.removeEventListener('pagehide', guardar);
    document.removeEventListener('visibilitychange', alOcultar);
  });

  return {
    restaurar(): void {
      listo = true;
      if (!activo()) return;
      const previo = leerLocal<{ dia: string; datos: Record<string, any> }>(clave());
      if (previo?.dia !== hoyISO()) return;
      for (const [k, c] of Object.entries(campos)) {
        if (!(k in previo.datos)) continue;
        const v = previo.datos[k];
        const valor = v?.conjunto ? new Set(v.conjunto) : v;
        if (typeof c === 'function') c.set(valor);
        else c.poner(valor);
      }
    },
  };
}

export function borrarBorradores(): void {
  quitarLocales(PREFIJO);
}
