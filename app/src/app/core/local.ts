export function leerLocal<T>(clave: string): T | null {
  try {
    const v = localStorage.getItem(clave);
    return v === null ? null : (JSON.parse(v) as T);
  } catch {
    return null;
  }
}

export function guardarLocal(clave: string, valor: unknown): void {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
  }
}

export function quitarLocales(prefijo: string): void {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(prefijo)).forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ídem.
  }
}
