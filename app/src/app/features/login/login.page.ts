import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ROLES, Rol, RolInfo } from '../../core/roles';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly roles = ROLES;
  readonly features = [
    'Cada menudo con su peso',
    'Yapes y deudas al día',
    'Sabes si ganas o pierdes',
  ];

  readonly rolId = signal<Rol>('mercado');
  readonly rol = computed<RolInfo>(() => this.roles.find((r) => r.id === this.rolId())!);
  readonly verClave = signal(false);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  usuario = '';
  clave = '';

  elegir(rol: Rol): void {
    this.rolId.set(rol);
    this.error.set(null);
  }

  async entrar(): Promise<void> {
    if (this.cargando()) return;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const perfil = await this.auth.entrar(this.usuario, this.clave);
      // El admin entra a la sección que eligió; las demás van siempre a su propio rol.
      const destino = perfil.rol === 'admin' ? this.rolId() : perfil.rol;
      await this.router.navigate(['/', destino]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo entrar. Inténtalo otra vez.');
    } finally {
      this.cargando.set(false);
    }
  }

  olvide(): void {
    this.error.set('Pide a la administradora que te ponga una contraseña nueva.');
  }
}
