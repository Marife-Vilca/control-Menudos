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

  usuario = '';
  clave = '';

  elegir(rol: Rol): void {
    this.rolId.set(rol);
  }

  async entrar(): Promise<void> {
    // Sin autenticación real todavía: solo entra al Inicio del rol elegido.
    this.auth.entrarComo(this.rolId());
    await this.router.navigate(['/', this.rolId()]);
  }

  olvide(): void {
    alert('Pide a la administradora que restablezca tu contraseña.');
  }
}
