import { AvisosService } from './avisos.service';

const SOLO_LECTURA = ['/rpc/costo_camal'];
const SIN_BLOQUEO = ['/rest/v1/jornadas'];

export function fetchConAvisos(avisos: AvisosService): typeof fetch {
  return (entrada, opciones) => {
    const url = entrada instanceof Request ? entrada.url : String(entrada);
    const metodo = (opciones?.method ?? (entrada instanceof Request ? entrada.method : 'GET')).toUpperCase();
    const peticion = fetch(entrada, opciones);
    const escribe = metodo !== 'GET' && metodo !== 'HEAD'
      && (url.includes('/rest/v1/') || url.includes('/functions/v1/'))
      && !SOLO_LECTURA.some((s) => url.includes(s));
    if (!escribe) return peticion;
    return avisos.seguir(peticion, metodo === 'DELETE' ? 'Eliminado' : 'Guardado', !SIN_BLOQUEO.some((s) => url.includes(s)));
  };
}
