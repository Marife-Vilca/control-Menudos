import { Injectable, inject } from '@angular/core';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { AvisosService } from './avisos.service';
import { fetchConAvisos } from './fetch-con-avisos';


@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private readonly avisos = inject(AvisosService);
  private cliente: SupabaseClient | null = null;

  get configurado(): boolean {
    return !!environment.supabaseUrl && !!environment.supabaseAnonKey;
  }

  get client(): SupabaseClient {
    if (!this.configurado) {
      throw new Error('Supabase no está configurado: completa supabaseUrl y supabaseAnonKey en environment.ts');
    }
    this.cliente ??= createClient(environment.supabaseUrl, environment.supabaseAnonKey, {
      global: { fetch: fetchConAvisos(this.avisos) },
    });
    return this.cliente;
  }
}
