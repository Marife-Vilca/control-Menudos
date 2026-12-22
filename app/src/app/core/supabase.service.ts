import { Injectable } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';

/**
 * Cliente único de Supabase para toda la app.
 * Usa solo la clave pública "anon"; la seguridad real va en las políticas RLS.
 */
@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private cliente: SupabaseClient | null = null;

  /** true cuando environment.ts ya tiene URL y clave anon. */
  get configurado(): boolean {
    return !!environment.supabaseUrl && !!environment.supabaseAnonKey;
  }

  get client(): SupabaseClient {
    if (!this.configurado) {
      throw new Error('Supabase no está configurado: completa supabaseUrl y supabaseAnonKey en environment.ts');
    }
    this.cliente ??= createClient(environment.supabaseUrl, environment.supabaseAnonKey);
    return this.cliente;
  }
}
