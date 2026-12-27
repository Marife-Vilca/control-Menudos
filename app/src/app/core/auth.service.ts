import { Injectable, computed, inject, signal } from '@angular/core';
import { borrarBorradores } from './borrador';
import { Rol, esRol } from './roles';
import { SupabaseService } from './supabase.service';
import { olvidarRuta } from './ultima-ruta';
import { usuarioAEmail } from './usuario';

export interface Perfil {
  user_id: string;
  nombre: string;
  rol: Rol;
  activo: boolean;
  usuario: string | null;
}

/** Sesión de la usuaria con Supabase Auth; el rol sale de la tabla perfiles. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly _perfil = signal<Perfil | null>(null);

  readonly perfil = this._perfil.asReadonly();
  readonly rol = computed<Rol | null>(() => this._perfil()?.rol ?? null);
  readonly logueado = computed(() => this._perfil() !== null);

  /** Se resuelve cuando ya se sabe si había una sesión guardada. */
  readonly listo: Promise<void> = this.iniciar();

  private async iniciar(): Promise<void> {
    if (!this.supabase.configurado) return;
    const auth = this.supabase.client.auth;
    try {
      const { data } = await auth.getSession();
      if (data.session) {
        const perfil = await this.cargarPerfil(data.session.user.id);
        if (!perfil?.activo) await auth.signOut();
      }
    } catch {
      this._perfil.set(null);
    }
    auth.onAuthStateChange((evento) => {
      if (evento === 'SIGNED_OUT') this._perfil.set(null);
    });
  }

  /** Inicia sesión. Devuelve el perfil o lanza un Error con un mensaje para mostrar. */
  async entrar(usuario: string, clave: string): Promise<Perfil> {
    const email = usuarioAEmail(usuario);
    if (!email) {
      throw new Error('Escribe tu usuario: solo letras, números, punto o guion bajo.');
    }
    if (!clave) throw new Error('Escribe tu contraseña.');

    const auth = this.supabase.client.auth;
    const { data, error } = await auth.signInWithPassword({ email, password: clave });
    if (error || !data.user) {
      const baneado = error?.message?.toLowerCase().includes('banned');
      throw new Error(
        baneado ? 'Tu cuenta está desactivada. Habla con la administradora.' : 'Usuario o contraseña incorrectos.',
      );
    }

    const perfil = await this.cargarPerfil(data.user.id);
    if (!perfil || !perfil.activo) {
      await auth.signOut();
      throw new Error(
        perfil ? 'Tu cuenta está desactivada. Habla con la administradora.' : 'Tu cuenta no tiene rol asignado. Habla con la administradora.',
      );
    }
    return perfil;
  }

  async salir(): Promise<void> {
    // Al salir no queda nada a medias para quien entre después.
    borrarBorradores();
    olvidarRuta();
    this._perfil.set(null);
    if (this.supabase.configurado) {
      await this.supabase.client.auth.signOut();
    }
  }

  private async cargarPerfil(userId: string): Promise<Perfil | null> {
    const { data, error } = await this.supabase.client
      .from('perfiles')
      .select('user_id, nombre, rol, activo, usuario')
      .eq('user_id', userId)
      .maybeSingle();
    const perfil = !error && data && esRol(data.rol) ? (data as Perfil) : null;
    this._perfil.set(perfil);
    return perfil;
  }
}
