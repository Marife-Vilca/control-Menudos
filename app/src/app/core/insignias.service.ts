import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';

/** Números que aparecen al lado del menú (p. ej. menudos sin peso). */
@Injectable({ providedIn: 'root' })
export class InsigniasService {
  private readonly supabase = inject(SupabaseService);
  readonly valores = signal<Record<string, number>>({});

  private readonly contadores: Record<string, () => Promise<number>> = {
    sinPeso: async () => {
      const { count } = await this.supabase.client
        .from('menudos')
        .select('id', { count: 'exact', head: true })
        .is('peso_kg', null);
      return count ?? 0;
    },
  };

  async refrescar(claves: string[]): Promise<void> {
    const nuevos: Record<string, number> = { ...this.valores() };
    await Promise.all(
      claves
        .filter((k) => this.contadores[k])
        .map(async (k) => {
          try {
            nuevos[k] = await this.contadores[k]();
          } catch {
            /* sin conexión: se deja el valor anterior */
          }
        }),
    );
    this.valores.set(nuevos);
  }
}
