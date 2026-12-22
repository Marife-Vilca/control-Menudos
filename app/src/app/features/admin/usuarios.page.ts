import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService, Perfil } from '../../core/auth.service';
import { ROLES, Rol, RolInfo } from '../../core/roles';
import { PATRON_USUARIO, normalizarUsuario } from '../../core/usuario';
import { UsuariosService } from '../../core/usuarios.service';

@Component({
  selector: 'app-usuarios',
  imports: [FormsModule],
  templateUrl: './usuarios.page.html',
  styleUrl: './usuarios.page.scss',
})
export class UsuariosPage implements OnInit {
  private readonly servicio = inject(UsuariosService);
  private readonly auth = inject(AuthService);

  readonly roles = ROLES;
  readonly lista = signal<Perfil[]>([]);
  readonly cargando = signal(true);
  readonly ocupado = signal<string | null>(null); // user_id en proceso, o 'nuevo'
  readonly mensaje = signal<{ tipo: 'ok' | 'error'; texto: string } | null>(null);
  readonly mostrarNuevo = signal(false);
  readonly claveDe = signal<string | null>(null); // user_id al que se le cambia la contraseña

  readonly miId = computed(() => this.auth.perfil()?.user_id);

  nuevo = { nombre: '', usuario: '', clave: '', rol: 'mercado' as Rol };

  /** El usuario se escribe siempre en minúsculas y sin espacios. */
  limpiarUsuario(v: string): string {
    return v.toLowerCase().replace(/\s+/g, '');
  }
  usuarioValido(): boolean {
    return PATRON_USUARIO.test(this.nuevo.usuario);
  }
  nuevaClave = '';

  async ngOnInit(): Promise<void> {
    await this.recargar();
  }

  infoRol(rol: Rol): RolInfo {
    return this.roles.find((r) => r.id === rol)!;
  }

  abrirNuevo(): void {
    this.nuevo = { nombre: '', usuario: '', clave: '', rol: 'mercado' };
    this.mostrarNuevo.set(true);
    this.mensaje.set(null);
  }

  async crear(): Promise<void> {
    const usuario = normalizarUsuario(this.nuevo.usuario);
    const nombre = this.nuevo.nombre.trim();
    if (!nombre) return this.error('Escribe el nombre.');
    if (!PATRON_USUARIO.test(usuario)) {
      return this.error('El usuario debe tener de 3 a 30 letras o números, sin espacios (puede llevar punto o guion bajo).');
    }
    if (this.nuevo.clave.length < 6) return this.error('La contraseña debe tener al menos 6 caracteres.');

    await this.hacer('nuevo', async () => {
      await this.servicio.crear({ ...this.nuevo, nombre, usuario });
      this.mostrarNuevo.set(false);
      return `Listo: ${nombre} ya puede entrar con el usuario "${usuario}".`;
    });
  }

  async cambiarRol(p: Perfil, rol: Rol): Promise<void> {
    if (rol === p.rol) return;
    await this.hacer(p.user_id, async () => {
      await this.servicio.cambiarRol(p.user_id, rol);
      return `${p.nombre} ahora es ${this.infoRol(rol).nombre}.`;
    });
  }

  async alternarActivo(p: Perfil): Promise<void> {
    const activar = !p.activo;
    await this.hacer(p.user_id, async () => {
      await this.servicio.cambiarActivo(p.user_id, activar);
      return activar ? `${p.nombre} puede volver a entrar.` : `${p.nombre} ya no puede entrar.`;
    });
  }

  abrirClave(p: Perfil): void {
    this.nuevaClave = '';
    this.claveDe.set(this.claveDe() === p.user_id ? null : p.user_id);
  }

  async guardarClave(p: Perfil): Promise<void> {
    if (this.nuevaClave.length < 6) return this.error('La contraseña debe tener al menos 6 caracteres.');
    await this.hacer(p.user_id, async () => {
      await this.servicio.cambiarClave(p.user_id, this.nuevaClave);
      this.claveDe.set(null);
      return `Contraseña de ${p.nombre} cambiada.`;
    });
  }

  private async hacer(id: string, accion: () => Promise<string>): Promise<void> {
    this.ocupado.set(id);
    this.mensaje.set(null);
    try {
      const texto = await accion();
      this.mensaje.set({ tipo: 'ok', texto });
      await this.recargar();
    } catch (e) {
      this.error(e instanceof Error ? e.message : 'Algo salió mal.');
    } finally {
      this.ocupado.set(null);
    }
  }

  private async recargar(): Promise<void> {
    try {
      this.lista.set(await this.servicio.listar());
    } catch (e) {
      this.error(e instanceof Error ? e.message : 'No se pudo cargar la lista.');
    } finally {
      this.cargando.set(false);
    }
  }

  private error(texto: string): void {
    this.mensaje.set({ tipo: 'error', texto });
  }
}
