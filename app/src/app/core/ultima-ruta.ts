import { guardarLocal, leerLocal, quitarLocales } from './local';

const CLAVE = 'vc.ruta';

export function recordarRuta(url: string): void {
  if (url !== '/' && !url.startsWith('/login')) guardarLocal(CLAVE, url);
}

export function ultimaRuta(): string | null {
  return leerLocal<string>(CLAVE);
}

export function olvidarRuta(): void {
  quitarLocales(CLAVE);
}
