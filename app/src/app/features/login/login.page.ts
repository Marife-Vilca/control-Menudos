import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { Rol, puedeEntrar } from '../../core/roles';
import { ultimaRuta } from '../../core/ultima-ruta';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class LoginPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly verClave = signal(false);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  usuario = '';
  clave = '';

  async ngOnInit(): Promise<void> {
    await this.auth.listo;
    const rol = this.auth.rol();
    if (!rol) return;
    const ruta = ultimaRuta();
    const seccion = ruta?.split(/[/?]/)[1] as Rol;
    await this.router.navigateByUrl(ruta && puedeEntrar(rol, seccion) ? ruta : '/' + rol);
  }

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
