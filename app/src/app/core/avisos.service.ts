import { Injectable, signal } from '@angular/core';

export type TipoAviso = 'ok' | 'error';
export interface Aviso { id: number; tipo: TipoAviso; texto: string }

const DURACION: Record<TipoAviso, number> = { ok: 3500, error: 7000 };
const SOLTAR_MS = 350;
const GENERICO_MS = 600;

@Injectable({ providedIn: 'root' })
export class AvisosService {
  private readonly _lista = signal<Aviso[]>([]);
  private readonly _ocupado = signal(0);
  private siguiente = 0;
  private generico: ReturnType<typeof setTimeout> | undefined;

  readonly lista = this._lista.asReadonly();
  /** Mayor que cero mientras se está guardando algo. */
  readonly ocupado = this._ocupado.asReadonly();

  ok(texto: string): void { this.mostrar('ok', texto); }
  error(texto: string): void { this.mostrar('error', texto); }

  cerrar(id: number): void {
    this._lista.update((l) => l.filter((a) => a.id !== id));
  }

  async seguir(peticion: Promise<Response>, texto: string, bloquea: boolean): Promise<Response> {
    const antes = this.siguiente;
    clearTimeout(this.generico);
    if (bloquea) this._ocupado.update((n) => n + 1);
    try {
      const r = await peticion;
      if (r.ok) {
        this.generico = setTimeout(() => {
          if (this.siguiente === antes) this.ok(texto);
        }, GENERICO_MS);
      }
      return r;
    } catch (e) {
      this.error('No hay conexión. Revisa tu internet: no se guardó.');
      throw e;
    } finally {
      if (bloquea) setTimeout(() => this._ocupado.update((n) => n - 1), SOLTAR_MS);
    }
  }

  private mostrar(tipo: TipoAviso, texto: string): void {
    const id = ++this.siguiente;
    // El mismo mensaje no se apila: se renueva. Máximo tres a la vez.
    this._lista.update((l) => [...l.filter((a) => a.texto !== texto), { id, tipo, texto }].slice(-3));
    setTimeout(() => this.cerrar(id), DURACION[tipo]);
  }
}
