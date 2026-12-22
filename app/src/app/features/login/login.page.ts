import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly verClave = signal(false);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  usuario = '';
  clave = '';

  /** Cada persona entra directo a su rol; no tiene que elegirlo. */
  async entrar(): Promise<void> {
    if (this.cargando()) return;
    if (!this.usuario.trim() || !this.clave) {
      this.error.set('Escribe tu usuario y tu contraseña.');
      return;
    }
    this.cargando.set(true);
    this.error.set(null);
    try {
      const perfil = await this.auth.entrar(this.usuario, this.clave);
      await this.router.navigate(['/', perfil.rol]);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo entrar. Inténtalo otra vez.');
    } finally {
      this.cargando.set(false);
    }
  }

}
