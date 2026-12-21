import { Injectable, inject } from '@angular/core';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { Perfil } from './auth.service';
import { Rol } from './roles';
import { SupabaseService } from './supabase.service';

export interface NuevoUsuario {
  nombre: string;
  usuario: string;
  clave: string;
  rol: Rol;
}

/** Administración de usuarias (solo admin). Las cuentas las crea la función admin-usuarios. */
@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly supabase = inject(SupabaseService);

  async listar(): Promise<Perfil[]> {
    const { data, error } = await this.supabase.client
      .from('perfiles')
      .select('user_id, nombre, rol, activo, usuario')
      .order('activo', { ascending: false })
      .order('nombre');
    if (error) throw new Error('No se pudo cargar la lista de usuarios.');
    return data as Perfil[];
  }

  crear(u: NuevoUsuario): Promise<void> {
    return this.llamar({ accion: 'crear', nombre: u.nombre, usuario: u.usuario, clave: u.clave, rol: u.rol });
  }

  cambiarRol(userId: string, rol: Rol): Promise<void> {
    return this.llamar({ accion: 'actualizar', user_id: userId, rol });
  }

  cambiarActivo(userId: string, activo: boolean): Promise<void> {
    return this.llamar({ accion: 'actualizar', user_id: userId, activo });
  }

  cambiarClave(userId: string, clave: string): Promise<void> {
    return this.llamar({ accion: 'clave', user_id: userId, clave });
  }

  private async llamar(body: Record<string, unknown>): Promise<void> {
    const { error } = await this.supabase.client.functions.invoke('admin-usuarios', { body });
    if (!error) return;
    let mensaje = 'No se pudo completar. Revisa tu conexión e inténtalo otra vez.';
    if (error instanceof FunctionsHttpError) {
      try {
        const cuerpo = await error.context.json();
        if (typeof cuerpo?.error === 'string') mensaje = cuerpo.error;
      } catch {
        /* respuesta sin JSON */
      }
    }
    throw new Error(mensaje);
  }
}
