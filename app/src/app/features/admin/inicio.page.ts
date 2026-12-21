import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { ROLES } from '../../core/roles';

@Component({
  selector: 'app-admin-inicio',
  imports: [RouterLink],
  template: `
    <main class="inicio">
      <header>
        <span class="badge">Admin</span>
        <button type="button" class="salir" (click)="salir()">Salir</button>
      </header>
      <h1>Hola, {{ auth.perfil()?.nombre }}</h1>
      <p>Desde aquí entras a todas las secciones.</p>

      <nav class="accesos">
        <a routerLink="/admin/usuarios" class="acceso" style="--c: #C2553D">
          <strong>Usuarios</strong>
          <small>Crear, desactivar y cambiar contraseñas</small>
        </a>
        @for (r of secciones; track r.id) {
          <a [routerLink]="['/', r.id]" class="acceso" [style.--c]="r.color">
            <strong>{{ r.nombre }}</strong>
            <small>{{ r.descripcion }}</small>
          </a>
        }
      </nav>
    </main>
  `,
  styles: `
    .inicio { max-width: 960px; margin: 0 auto; padding: 24px; }
    header { display: flex; justify-content: space-between; align-items: center; }
    .badge { background: #C2553D; color: #fff; padding: 4px 12px; border-radius: 999px; font-weight: 700; font-size: 13px; }
    .salir { background: none; border: 1px solid #d8d6e3; border-radius: 10px; padding: 8px 14px; cursor: pointer; }
    h1 { margin: 32px 0 4px; font-size: 28px; }
    p { margin: 0 0 24px; color: #6b6880; }
    .accesos { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; }
    .acceso { display: flex; flex-direction: column; gap: 4px; padding: 16px; border-radius: 14px; background: #fff;
      border: 1.5px solid #e4e2ee; border-left: 5px solid var(--c); text-decoration: none; color: #1c1a2e; }
    .acceso:hover { border-color: var(--c); }
    small { color: #8a879b; }
  `,
})
export class AdminInicioPage {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  protected readonly secciones = ROLES.filter((r) => r.id !== 'admin');

  async salir(): Promise<void> {
    await this.auth.salir();
    await this.router.navigate(['/login']);
  }
}
