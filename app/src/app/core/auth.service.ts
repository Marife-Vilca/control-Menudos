import { Injectable, computed, inject, signal } from '@angular/core';
import { Rol, esRol } from './roles';
import { SupabaseService } from './supabase.service';

const CLAVE_ROL = 'vc.rol';

/**
 * Sesión del usuario.
 * Por ahora solo guarda el rol elegido en el login (sin autenticación real).
 * Más adelante: signInWithPassword de Supabase y leer el rol desde la tabla de perfiles.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly _rol = signal<Rol | null>(this.leerRolGuardado());

  readonly rol = this._rol.asReadonly();
  readonly logueado = computed(() => this._rol() !== null);

  /** Placeholder: entra con el rol elegido sin validar usuario/contraseña. */
  entrarComo(rol: Rol): void {
    this._rol.set(rol);
    sessionStorage.setItem(CLAVE_ROL, rol);
  }

  async salir(): Promise<void> {
    this._rol.set(null);
    sessionStorage.removeItem(CLAVE_ROL);
    if (this.supabase.configurado) {
      await this.supabase.client.auth.signOut();
    }
  }

  private leerRolGuardado(): Rol | null {
    const valor = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(CLAVE_ROL) : null;
    return esRol(valor) ? valor : null;
  }
}
